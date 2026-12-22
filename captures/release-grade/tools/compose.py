# raw/*.png → out/ : 전후 비교(전 = 풍성한 배치 시안, 후 = 출시 수준 시안) + 후 단독
from PIL import Image, ImageDraw, ImageFont
import pathlib, shutil
S=pathlib.Path(__file__).parent; OUT=S/'out'; OUT.mkdir(exist_ok=True)
f=lambda w,s: ImageFont.truetype(str(S/f'home/assets/fonts/Pretendard-{w}.otf'),s)
BG='#1A1F1D'; NOTE='기존 색 토큰만 · 390×844 첫 화면'
def comp(out,title,sub,shots):
    I=[(l,Image.open(S/f'raw/{n}.png').convert('RGB')) for l,n in shots]
    P,G,T=64,64,300; W=P*2+sum(i.width for _,i in I)+G*(len(I)-1); H=T+max(i.height for _,i in I)+P
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im)
    d.text((P,48),title,font=f('ExtraBold',60),fill='white'); d.text((P,130),sub,font=f('SemiBold',32),fill='#C9D3CF')
    d.text((W-P-d.textlength(NOTE,font=f('Bold',32)),134),NOTE,font=f('Bold',32),fill='white')
    x=P
    for l,i in I:
        assert d.textlength(l,font=f('Bold',34))<=i.width,l
        d.text((x,224),l,font=f('Bold',34),fill='white')
        m=Image.new('L',i.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,i.width-1,i.height-1),44,fill=255)
        im.paste(i,(x,T),m); d.rounded_rectangle((x,T,x+i.width-1,T+i.height-1),44,outline='#4A5752',width=2); x+=i.width+G
    im.save(OUT/out,optimize=True)
B,A='전 · 풍성한 배치 시안','후 · 출시 수준 시안'
for n,k,t,sub in (('01','home','홈 · 응답 전','총무 화면 · 참석 응답 전'),('02','home-voted','홈 · 응답 후','총무 화면 · ✓ 참석을 누른 뒤'),
                  ('03','pre','매치데이 · 경기 전','총무 화면 · 참석 탭'),('04','day','매치데이 · 경기 당일','총무 화면 · 2쿼터 타이머 진행 중 · 기록 탭'),('05','post','매치데이 · 종료 후','총무 화면 · MVP 투표 전 · 결과 탭')):
    comp(f'{n}-{k}-compare.png',t,sub,[(B,f'{k}-rich'),(A,f'{k}-rel')])
    shutil.copy(S/f'raw/{k}-rel.png',OUT/f'{n}-{k}-after.png')
shutil.copy(S/'raw/home-rel-full.png',OUT/'06-home-after-full.png')
shutil.copy(S/'raw/day-rel-goal.png',OUT/'07-day-after-goal.png')
