from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.deps import current_user, owned_recording
from app.schemas.schemas import TaskIn, TaskPatch
from app.utils.timestamps import clean, new_id, now

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("")
async def list_tasks(status: str | None = None, user: dict = Depends(current_user)):
    query = {"user_id": user["user_id"]}
    if status:
        query["status"] = status
    return [clean(t) for t in await get_db().tasks.find(query).sort("created_at", -1).to_list(1000)]


@router.post("", status_code=201)
async def add_task(body: TaskIn, user: dict = Depends(current_user)):
    await owned_recording(body.recording_id, user)
    task = {**body.model_dump(), "task_id": new_id(), "user_id": user["user_id"], "status": "Pending",
            "source": "manual", "edited": True, "related_discussion": "", "timestamp": 0, "created_at": now()}
    await get_db().tasks.insert_one(dict(task))
    return task


@router.patch("/{task_id}")
async def patch_task(task_id: str, body: TaskPatch, user: dict = Depends(current_user)):
    changes = body.model_dump(exclude_none=True)
    query = {"task_id": task_id, "user_id": user["user_id"]}
    result = await get_db().tasks.update_one(query, {"$set": {**changes, "edited": True}})
    if not result.matched_count:
        raise HTTPException(404, "Task not found")
    return clean(await get_db().tasks.find_one(query))


@router.delete("/{task_id}", status_code=204)
async def delete_task(task_id: str, user: dict = Depends(current_user)):
    result = await get_db().tasks.delete_one({"task_id": task_id, "user_id": user["user_id"]})
    if not result.deleted_count:
        raise HTTPException(404, "Task not found")
