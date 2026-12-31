"""Optional Celery deployment for public source refreshes. Single worker queue."""

import os
from pathlib import Path

from celery import Celery
from celery.schedules import crontab

from scripts.release import candidate

app = Celery("atlas", broker=os.environ["ATLAS_BROKER"])
app.conf.update(
    accept_content=["json"],
    task_serializer="json",
    worker_prefetch_multiplier=1,
    task_ignore_result=True,
    beat_schedule={
        "monthly-public-release": {
            "task": "atlas.refresh",
            "schedule": crontab(day_of_month=4, hour=4, minute=15),
        }
    },
)


@app.task(name="atlas.refresh")
def refresh():
    return str(candidate(Path("private/releases")))
