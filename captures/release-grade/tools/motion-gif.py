# motion/gif/*.png (40ms 간격 프레임) → motion/<장면>-<모드>.gif. 앞 0.5초·뒤 1초 정지 화면을 붙인다
import glob, os, collections, pathlib
from PIL import Image
os.chdir(pathlib.Path(__file__).parent/'motion')
g=collections.defaultdict(list)
for f in sorted(glob.glob('gif/*.png')): g[os.path.basename(f).rsplit('-',1)[0]].append(f)
for k,fs in g.items():
    ims=[Image.open(f).convert('RGB') for f in fs]
    ims=[ims[0]]*12+ims+[ims[-1]]*25
    q=[im.quantize(colors=128, method=Image.Quantize.MEDIANCUT) for im in ims]
    q[0].save(f'{k}.gif', save_all=True, append_images=q[1:], duration=40, loop=0, optimize=True)
    print(k, len(fs), os.path.getsize(f'{k}.gif')//1024,'KB')
