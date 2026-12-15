"""
Batch MongoDB write helper for Career Intelligence Engine (CIE).

Uses native PyMongo `bulk_write` (ordered=False) against real Motor/MongoDB Atlas
collections to collapse hundreds of sequential network round-trips into a handful of
batches, while remaining compatible with in-memory FakeCollection test doubles.
"""

from typing import Any, Dict, List, Tuple

try:
    from pymongo import UpdateOne, InsertOne
    HAS_PYMONGO_OPS = True
except ImportError:
    HAS_PYMONGO_OPS = False


async def bulk_write_ops(
    collection: Any,
    ops: List[Dict[str, Any]],
    batch_size: int = 250,
) -> Dict[str, int]:
    """
    Execute a list of normalized write descriptors against a Mongo/Motor collection.

    Supported descriptor shapes:
      - {"type": "insert", "doc": {...}}
      - {"type": "upsert", "filter": {...}, "set": {...}, "set_on_insert": {...} (optional)}
      - {"type": "update", "filter": {...}, "set": {...}}
    """
    if collection is None or not ops:
        return {"inserted": 0, "upserted": 0, "modified": 0, "batches": 0}

    inserted = 0
    upserted = 0
    modified = 0
    batches = 0

    use_native_bulk = HAS_PYMONGO_OPS and callable(getattr(collection, "bulk_write", None))

    if use_native_bulk:
        for i in range(0, len(ops), batch_size):
            chunk = ops[i : i + batch_size]
            pymongo_ops = []
            for item in chunk:
                op_type = item.get("type")
                if op_type == "insert":
                    pymongo_ops.append(InsertOne(item["doc"]))
                elif op_type in ("upsert", "update"):
                    update_doc: Dict[str, Any] = {}
                    if item.get("set"):
                        update_doc["$set"] = item["set"]
                    if item.get("set_on_insert"):
                        update_doc["$setOnInsert"] = item["set_on_insert"]
                    if not update_doc:
                        continue
                    pymongo_ops.append(
                        UpdateOne(
                            item["filter"],
                            update_doc,
                            upsert=(op_type == "upsert"),
                        )
                    )
            if pymongo_ops:
                res = await collection.bulk_write(pymongo_ops, ordered=False)
                inserted += int(getattr(res, "inserted_count", 0) or 0)
                upserted += int(getattr(res, "upserted_count", 0) or 0)
                modified += int(getattr(res, "modified_count", 0) or 0)
                batches += 1
        return {
            "inserted": inserted,
            "upserted": upserted,
            "modified": modified,
            "batches": batches,
        }

    # Test-fake compatibility path (sequential against in-memory FakeCollection)
    for item in ops:
        op_type = item.get("type")
        if op_type == "insert":
            await collection.insert_one(item["doc"])
            inserted += 1
        elif op_type in ("upsert", "update"):
            update_doc = {}
            if item.get("set"):
                update_doc["$set"] = item["set"]
            if item.get("set_on_insert"):
                update_doc["$setOnInsert"] = item["set_on_insert"]
            if not update_doc:
                continue
            await collection.update_one(
                item["filter"],
                update_doc,
                upsert=(op_type == "upsert"),
            )
            if op_type == "upsert":
                upserted += 1
            else:
                modified += 1
    return {
        "inserted": inserted,
        "upserted": upserted,
        "modified": modified,
        "batches": 1 if ops else 0,
    }
