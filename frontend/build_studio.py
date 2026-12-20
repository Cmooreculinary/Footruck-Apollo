"""Export the entire offline studio including current supplier observations."""
import base64
import html
import re
import sys
from pathlib import Path
root=Path(__file__).resolve().parent
s=(root/'studio.html').read_text(encoding='utf8')
names=re.findall(r"\['[^']+','((?:truck_|chassis_)[^']+)'",s)
if len(names)!=8:
    raise ValueError('Review fleet assets')
images=['data:image/webp;base64,'+base64.b64encode((root/'public/trucks'/f'{n}.webp').read_bytes()).decode() for n in names]
s=s.replace('<link rel="stylesheet" href="public/apollo-fonts.css">',"<style>"+(root/"public/apollo-fonts.css").read_text()+"</style>")
prices=html.escape((root/'public/kitchen-pricing.html').read_text(encoding='utf8'),quote=True)
s=s.replace("fleet.map(t=>'public/trucks/'+t[1]+'.webp')",str(images))
s=s.replace('src="public/kitchen-pricing.html"',f'id="pricingFrame" srcdoc="{prices}"')
target=Path(sys.argv[1]) if len(sys.argv)>1 else root/'Apollo-PH.html'
target.write_text(s,encoding='utf8')
