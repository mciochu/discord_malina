"""Rebuild the reviewed local corpus from a saved public dataset snapshot.
No publication or live API calls. The manifest pins each approved text and the
entire file, so a changed source needs a new editorial review."""
import hashlib
import json
import sys
from urllib.request import urlopen, Request
from urllib.parse import urlencode
from pathlib import Path
root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "src/brain-jokes-manifest.json").read_text())
if len(sys.argv) != 2:
    raise SystemExit("Usage: import-brain-jokes.py SNAPSHOT.json or --download")
if sys.argv[1] == "--download":
    # Fetch only pages needed by the approved manifest. No arbitrary new jokes.
    source = {}
    for offset in sorted({record["id"] // 100 * 100 for record in manifest["entries"]}):
        params = urlencode(dict(dataset="JonaszPotoniec/dowcipy-polish-jokes-dataset",
                                config="default", split="train", offset=offset, length=100))
        request = Request("https://datasets-server.huggingface.co/rows?" + params,
                          headers={"User-Agent": "Malina-reviewed-joke-import/1.0"})
        with urlopen(request, timeout=30) as response:
            result = json.load(response)
        source.update({item["row_idx"]: item["row"] for item in result["rows"]})
else:
    source = {row["index"]: row for row in json.loads(Path(sys.argv[1]).read_text())}
def digest(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()
rows = []
for record in manifest["entries"]:
    row = source[record["id"]]
    text = row["joke"].strip().replace("\r\n", "\n").replace("\r", "\n")
    text = "\n".join(line.strip() for line in text.split("\n"))
    if digest(text) != record["sha256"]:
        raise ValueError(f"Changed joke {record['id']}; editorial review required")
    rows.append(dict(id=record["id"], category=record["category"], text=text,
                     upvotes=row["upvotes"], downvotes=row["downvotes"]))
data = json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n"
if len(rows) != manifest["count"] or digest(data) != manifest["sha256"]:
    raise ValueError("Corpus differs from reviewed release")
path = root / "data/brain-jokes.json"
path.parent.mkdir(exist_ok=True)
temp = path.with_suffix(".tmp")
temp.write_text(data, encoding="utf-8")
temp.replace(path)
print(f"Verified {len(rows)} reviewed jokes")
