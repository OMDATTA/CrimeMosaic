"""Optional local fixture for the research dependencies."""

import tempfile
from pathlib import Path
from scripts.features import build

with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    f = root / "demo.csv"
    f.write_text(
        "date,latitude,longitude,category\n"
        + "".join(
            f"2024-{i:02}-01 23:00,41.005,-87.001,A\n" * (4 + i) for i in range(1, 5)
        )
    )
    station = root / "station.csv"
    station.write_text("latitude,longitude\n41.005,-87.001\n")
    context = root / "c.csv"
    context.write_text(
        "i,j,year,population,area_km2,land_use\n4100,-6693,2024,200,2,residential\n"
    )
    out, q = build(f, context, station)
    assert (
        out.iloc[-1].transport_m > 0
        and out.iloc[-1].night == 1
        and q["eligibleGroups"] == 4
    )
    assert out.iloc[-1].density == 100 and out.iloc[-1].historical_mean == 6
