"""Use the installed CLI to check the diagrams from board.cjs locally, without a CI token."""
from pathlib import Path
import json, tempfile, sys
sys.stdout.reconfigure(encoding='utf-8')
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import studio
for example in json.loads((root.parent/'tmp/trace-v2-diagrams.json').read_text('utf-8')):
    diagram,pins=studio.cloud_diagram(example)
    with tempfile.TemporaryDirectory(prefix='trace-check-') as tmp:
        path=Path(tmp)
        (path/'diagram.json').write_text(json.dumps(diagram),encoding='utf-8')
        print(pins,studio.fw.run([studio.fw.CLI,'lint'],path).strip()[:450])
