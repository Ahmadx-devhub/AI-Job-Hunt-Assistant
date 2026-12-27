"""Chroma stores only resume chunks; filter every query by resume ID."""
import hashlib
import math
import re
from functools import lru_cache
from config import DATA_DIR, EMBEDDING_MODE


def split_text(text: str, size: int = 900, overlap: int = 140) -> list[str]:
    # Chunking with overlap is intentionally plain Python, like a simple RAG splitter.
    return [text[i:i + size] for i in range(0, len(text), size - overlap)]


def hash_embedding(text: str) -> list[float]:
    """Offline demo embedding: hashed word counts, NOT semantic MiniLM embeddings."""
    vector = [0.0] * 384
    for token in re.findall(r"[a-z0-9+#.]+", text.lower()):
        index = int.from_bytes(hashlib.sha256(token.encode()).digest()[:4], "big") % 384
        vector[index] += 1
    norm = math.sqrt(sum(x*x for x in vector)) or 1
    return [x / norm for x in vector]


@lru_cache(maxsize=1)
def get_client():
    import chromadb
    from chromadb.config import Settings
    return chromadb.PersistentClient(path=str(DATA_DIR / "chroma"),
                                     settings=Settings(anonymized_telemetry=False))


@lru_cache(maxsize=1)
def get_collection():
    return get_client().get_or_create_collection(
        name=f"resumes_{EMBEDDING_MODE}", embedding_function=None
    )


@lru_cache(maxsize=1)
def minilm():
    from chromadb.utils.embedding_functions import DefaultEmbeddingFunction
    return DefaultEmbeddingFunction()


def embed(texts: list[str]) -> list[list[float]]:
    if EMBEDDING_MODE == "hash":
        return [hash_embedding(text) for text in texts]
    return [list(map(float, vector)) for vector in minilm()(texts)]


def index_resume(resume_id: str, text: str):
    chunks = split_text(text)
    get_collection().upsert(
        ids=[f"{resume_id}-{i}" for i in range(len(chunks))],
        documents=chunks,
        metadatas=[{"resume_id": resume_id, "chunk": i} for i in range(len(chunks))],
        embeddings=embed(chunks),
    )


def retrieve(resume_id: str, query: str, text: str, k: int = 4) -> list[str]:
    # Re-index if the embedding mode changed or vectors have been removed.
    collection = get_collection()
    existing = collection.get(where={"resume_id": resume_id}, include=[])
    if not existing["ids"]:
        index_resume(resume_id, text)
    result = collection.query(
        query_embeddings=embed([query]),
        n_results=min(k, len(split_text(text))),
        where={"resume_id": resume_id},
        include=["documents"],
    )
    return result["documents"][0] or []


def delete_resume_vectors(resume_id: str):
    # Remove from both supported embedding modes, even after changing .env.
    client = get_client()
    for collection in client.list_collections():
        name = collection if isinstance(collection, str) else collection.name
        if name in {"resumes_hash", "resumes_minilm"}:
            client.get_collection(name, embedding_function=None).delete(where={"resume_id": resume_id})
