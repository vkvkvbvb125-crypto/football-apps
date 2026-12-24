
(()=>{
const root=document.getElementById('kdviolet'),picker=root.querySelector('.pick')
let screens=[]
const icon=(name)=>'<i data-lucide="'+name+'" aria-hidden="true"></i>'
const btn=(a,t,c='',label='',style='')=>'<button type="button" class="cursor-interaction '+c+'" data-a="'+a+'" '+(style?'style="'+style+'" ':'')+(label?'aria-label="'+label+'"':'')+'>'+t+'</button>'
const close=btn('close',icon('x'),'ico','닫기')
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let fee=15000,billName='12월 구장비'
const money=n=>(fee*n).toLocaleString('ko-KR')+'원',week='일월화수목금토',pad=n=>String(n).padStart(2,'0')
const people=['김민준','이서준','최예준','강하준','조현우','박도윤','정지우','윤서진','한승우','김범준']
let paid=[1,1,0,0,0,2,2,2,2,2],seen=false
const status=['미납','확인 대기','완료'],count=k=>paid.filter(v=>v===k).length
const brand='<div class="brand"><i class="kmark"></i>Kickday</div>'
const games=[
{date:'2026-12-26',time:'20:00',loc:'잠실 풋살파크 A구장',type:'자체전',total:10,yes:9,mine:-1},
{date:'2026-12-28',time:'09:00',loc:'성수 하이파이브 2구장',type:'대외전',total:12,yes:6,mine:0},
{date:'2026-12-31',time:'20:00',loc:'잠실 풋살파크 A구장',type:'자체전',total:10,yes:10,mine:1}]
const defaultGames=JSON.stringify(games)
const options=['참석','보류','불참'],styles=['yes','wait','no'],accepted=g=>g.yes+Number(g.mine===0),now='2026-12-24'
const ordered=()=>games.map((g,j)=>j).sort((a,b)=>(games[a].date+games[a].time).localeCompare(games[b].date+games[b].time))
const dlabel=d=>Number(d.slice(5,7))+'월 '+Number(d.slice(-2))+'일 ('+week[new Date(d+'T12:00:00').getDay()]+')'
const colors=[['#3c385d','#cfc3ff'],['#3b4125','#def884'],['#483036','#ffb6a3'],['#45324f','#e3bef7'],['#273d48','#aadaef']]
const face=j=>'<span class="face" style="background:'+colors[j%5][0]+';color:'+colors[j%5][1]+'">'+(people[j]||approvedPeople[j-10]||'팀')[0]+'</span>'
const baseInit=page=>({page,modal:'',month:11,year:2026,day:'',filter:1,type:0,deadline:1,date:'2027-01-02',time:'20:00',loc:'',later:false,repeat:false,game:0,search:'',set:0})
const labels={"splash": "스플래시", "loading": "불러오는 중", "intro1": "서비스 소개", "intro2": "팀 초대 안내", "intro3": "일정 안내", "intro4": "팀 편성 안내", "intro5": "정산 안내", "intro6": "시작 안내", "permissions": "권한 안내", "login": "로그인", "emailin": "이메일 로그인", "socialin": "간편 로그인", "signupform": "회원가입", "termsdoc": "약관 보기", "forgot": "비밀번호 찾기", "resetpw": "비밀번호 재설정", "teamstart": "팀 시작", "makeclub": "팀 만들기", "joinclub": "초대 코드 입력", "home": "팀장 홈", "memberhome": "팀원 홈", "empty": "첫 경기 만들기", "homeerr": "홈 오류", "homeload": "홈 로딩", "poll": "참석자 명단", "voted": "투표 완료", "calendar": "월간 일정", "detail": "경기 상세", "menu": "경기 관리 메뉴", "editgame": "경기 수정", "booking": "구장 예약 기록", "calempty": "일정 없음", "calerror": "일정 오류", "create": "경기 만들기", "deadline": "직접 마감 설정", "venue": "구장 검색", "venuedetail": "구장 상세", "ready": "경기 전 팀 편성", "match": "경기 기록", "result": "경기 종료", "livemember": "팀원 경기 화면", "autoresult": "자동 종료", "stuck": "기록 복구", "nomatch": "경기 없는 날", "pay": "팀장 정산", "memberpay": "팀원 정산", "pastpay": "지난 정산", "nopay": "정산 없음", "sendmoney": "송금 방법", "newpay": "정산 만들기", "bankform": "계좌 등록", "bankpick": "은행 선택", "team": "팀장용 팀 홈", "memberteam": "팀원용 팀 홈", "roster": "멤버 관리", "memberfind": "멤버 검색", "membernone": "검색 결과 없음", "posts": "공지 목록", "post": "공지 상세", "compose": "공지 작성", "pollform": "투표 만들기", "regionsearch": "활동 지역 검색", "manage": "팀 설정", "settingerror": "팀 설정 오류", "profile": "마이페이지", "settingspage": "앱 설정", "deletion": "계정 삭제 확인", "news": "알림", "nonews": "알림 없음", "badnews": "알림 오류", "error": "전체 오류", "offline": "오프라인"}
const sections=["앱 시작", "팀 기능 소개", "정산과 권한", "로그인", "가입과 계정 찾기", "비밀번호와 팀 생성", "팀 참여와 홈", "홈 상태", "참석 투표와 일정", "경기 관리", "예약과 일정 상태", "경기 만들기", "구장과 경기 준비", "경기 결과", "기록 복구와 정산", "정산 현황", "송금과 계좌 등록", "은행 선택과 팀", "멤버 검색", "팀 공지", "투표와 팀 설정", "내 정보와 설정", "탈퇴와 알림", "연결 상태"]
Object.assign(labels,{"discover":"경기 찾기","findfilters":"경기 필터","savedgames":"관심 경기","openpeople":"경기 상세 · 참여자","openinfo":"경기 상세 · 정보","openchat":"경기 상세 · 채팅","openconfirm":"참석 확인","mygames":"내 참여 경기","publishgame":"경기 등록","clubpanel":"팀 관리","hiring":"팀원 모집","applications":"가입 신청 관리","feesummary":"이번 경기 비용","feearchive":"비용 내역","player":"내 정보","noresults":"검색 결과 없음","records":"개인 기록","groundcard":"참석 후 구장 안내"});sections.push(...["경기 찾기와 관심 경기","참여자·경기 정보·채팅","참석과 경기 등록","팀 관리와 모집","정산과 내 정보","탐색 상태와 경기 기록"]);const pages=Object.keys(labels)
let states=[],narrow=false,section=-1,pos=0,zoom=false
const spaces=['잠실 풋살파크 A구장','성수 하이파이브 2구장','성수 하이파이브 1구장','서울숲 풋살장','한강 풋살파크 B구장']
const main=(a,t,i='')=>btn(a,(i?icon(i):'')+t,'action fix main')
const endBtn=(a,t,i='')=>'<div class="grow"></div><div class="inset">'+main(a,t,i)+'</div>'
const block=t=>'<div class="group">'+t+'</div>'
const strip=(n,t,sub='',a='',right='')=>{
let body=(n?'<div class="square">'+icon(n)+'</div>':'')+'<div class="grow"><strong>'+t+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</div>'+right+(a?'<div class="subtle">'+icon('chevron-right')+'</div>':'')
return a?btn(a,body,'line'):'<div class="line">'+body+'</div>'
}
const lead=(title,detail='')=>'<h2 class="lead">'+title+'</h2>'+(detail?'<div class="desc">'+detail+'</div>':'')
const badge=i=>'<div class="emblem">'+icon(i)+'</div>'
const rowBtn=(title,sub,key,val)=>'<label class="line"><div class="grow"><b>'+title+'</b><small>'+sub+'</small></div><input class="switch" type="checkbox" '+(val?'checked':'')+' data-f="'+key+'"></label>'
const field=(t,f,v='',pl='',kind='text')=>'<label><span class="field">'+t+'</span><input data-f="'+f+'" value="'+esc(v)+'" placeholder="'+esc(pl)+'" type="'+kind+'" maxlength="36"></label>'
const banner=(t)=>'<div class="banner">'+t+'</div>'
const kit=(j,txt)=>'<div class="kit '+(j?'alt':'')+'">'+txt+'</div>'
const faceRow=j=>'<div class="row">'+face(j)+'<strong>'+people[j]+'</strong></div>'
function detail(s){
let g=games[s.game]
return top('경기 상세',btn('p:menu',icon('ellipsis'),'ico','경기 관리'),back())+banner('<div class="between"><span class="stamp">'+g.type+'</span><span class="kicker">'+dlabel(g.date)+'</span></div><div class="metric" style="margin:17px 0 8px">'+g.time+'</div><div class="row">'+icon('map-pin')+esc(g.loc)+'</div><div class="divider"></div>'+vote(s.game))+title('경기 안내','p:poll','참석 명단')+block(strip('alarm-clock','투표 마감',g.deadline||'경기 시작 1일 전')+strip('shirt','유니폼','흰색 상의 · 개인 풋살화')+strip('map-pin','구장 정보',esc(g.loc),'p:venue'))+title('팀 공지')+block(strip('megaphone','경기 10분 전까지 모여 주세요','','p:post'))+endBtn('p:ready','매치데이 열기','timer')
}
function poll(s){
let g=games[s.game],yes=accepted(g),category=s.category||0,lists=[people.slice(0,g.yes),[],[],[]]
if(g.mine===0&&g.yes<10)lists[0].push(people[9])
else if(g.yes<10)lists[g.mine===-1?3:g.mine].push(people[9])
if(g.yes===6)lists[3].push(...people.slice(6,9))
return top('참석 현황','',back('detail'))+banner('<div class="kicker">'+dlabel(g.date)+' · '+g.time+'</div><div class="between" style="margin:8px 0 10px"><h2>참석 확정</h2><div><span class="metric">'+yes+'</span> / '+g.total+'명</div></div><div class="bar"><div style="width:'+yes/g.total*100+'%"></div></div>')+'<div class="inset">'+tabs('category',['참석','보류','불참','미응답'].map((t,j)=>t+' '+lists[j].length),category)+'</div><div style="padding-top:8px">'+(lists[category].map(p=>'<div class="between short">'+faceRow(people.indexOf(p))+'<small>'+(p===people[9]?'팀장 · 나':'멤버')+'</small></div>').join('')||'<div class="desc mid inset">해당하는 팀원이 없어요.</div>')+'</div>'+(lists[3].length?endBtn('sent','미응답자에게 알림 보내기','bell'):'<div class="inset sub mid">모든 팀원이 투표했어요.</div>')
}
function grounds(q){
return spaces.map((t,k)=>t.includes(q.trim())?strip('map-pin',t,['송파구 잠실동 · 최근 이용','성동구 성수동 · 최근 이용','성동구 성수동','성동구 성수동','광진구 자양동'][k],'checkvenue:'+k):'').join('')||'<div class="desc mid">검색 결과가 없어요.</div>'
}
function venue(s){
return top('구장 찾기','',back('create'))+'<input data-f="place" placeholder="구장명 검색" aria-label="구장명 검색" value="'+esc(s.place||'')+'">'+title('자주 가는 구장')+banner('<span class="eyebrow">HOME GROUND</span><h2 style="margin:20px 0 6px">잠실 풋살파크 A구장</h2><div class="kicker">서울 송파구 잠실동 · 실외</div><div class="inset">'+btn('choose:0','이 구장 선택','action compact main')+'</div>')+title('구장 목록')+'<div class="group groundlist">'+grounds(s.place||'')+'</div>'+endBtn('undecided','장소 미정으로 진행')
}
let mvp=-1,chosenFee=150000,pendingBill=false,clockEnd=0,playedTime=null,hasPlayed=false,lastOrder=null,roleMember=false
const won=n=>n.toLocaleString('ko-KR')+'원'
const share=(index,total=chosenFee)=>Math.floor(total/10)+(index<total%10?1:0)
const received=()=>paid.reduce((amt,state,j)=>amt+(state===2?share(j):0),0)
const estimate=v=>v>0&&Number.isSafeInteger(v)&&v<=99999999&&v>=10?(v%10?won(Math.floor(v/10))+'~'+won(Math.ceil(v/10)):won(v/10)):'금액 확인'
const formula=v=>v>=10&&v<=99999999&&Number.isSafeInteger(v)?(v%10?'참석 확정 순서로 앞 '+v%10+'명은 '+won(Math.ceil(v/10))+', 나머지 '+(10-v%10)+'명은 '+won(Math.floor(v/10))+'씩 내요.':'10명에게 같은 금액으로 나눠요.'):'10원 이상을 원 단위로 입력해 주세요.'
function pitch(s){
const points=[[50,15],[25,25],[75,25],[37,38],[63,38],[37,61],[63,61],[25,73],[75,73],[50,83]]
return '<div class="pitch">'+points.map(([x,y],j)=>{
let content=kit(j>=5,j%5+1)+'<span class="surname">'+order[j]+'</span>',style='left:'+x+'%;top:'+y+'%'
return s?btn('swap:'+j,content,'player '+(s.pick===j?'selected':''),(j>4?'B':'A')+'팀 '+order[j]+' 위치 교환',style):'<div class="player" style="'+style+'">'+content+'</div>'}).join('')+'</div>'
}
function ready(s){
return top('매치데이',btn('p:detail',icon('info')+'경기 정보','headerLink'))+'<div class="prebar"><div class="between"><h3>12월 26일 (토) 20:00</h3><span class="daytag">5 VS 5</span></div><div class="row">'+icon('map-pin')+'잠실 풋살파크 A구장 · 자체전</div></div><div class="minihead"><div class="row">'+kit(0,'A')+'A팀'+kit(1,'B')+'B팀</div>'+btn('shuffle',icon('shuffle')+'다시 섞기','subaction')+'</div>'+pitch(s)+'<div class="menuhelp">'+(s.pick===undefined?'선수 두 명을 차례로 누르면 자리가 바뀌어요.':order[s.pick]+' 선수와 자리를 바꿀 사람을 선택하세요.')+'</div>'+space+main('kick','경기 시작 · 12분','play')
}
let history=[0,1,0],finalScore=[3,2]
function match(s){
return top('매치데이',btn('lineup','팀 편성','action compact'))+'<div class="arena"><div class="between"><span class="stamp">'+(running?'LIVE':done?'종료':'일시 정지')+'</span><span class="kicker">12.26 · 자체전</span></div><div class="between" style="margin:22px 0 19px">'+[0,1].map(j=>'<div class="grow"><div class="row mid">'+kit(j,j?'B':'A')+'</div><div class="big">'+score[j]+'</div>'+btn('goal:'+j,icon('plus')+'득점','action compact full')+'</div>').join('<div style="width:38%"><div class="clock num">'+tick(sec)+'</div><small>남은 시간</small></div>')+'</div>'+main(done?'newgame':'toggle',done?'새 경기 준비':running?'일시 정지':'경기 재개',running?'pause':'play')+'</div><div class="grid2 inset">'+btn('undo',icon('undo-2')+'득점 취소','action')+btn('end','경기 종료','action')+'</div>'+title('득점 기록')+block(history.length?history.map((v,j)=>'<div class="line">'+kit(v,v?'B':'A')+'<div class="grow"><b>'+(v?'B팀':'A팀')+' 득점</b></div><strong class="num">'+history.slice(0,j+1).filter(x=>!x).length+' : '+history.slice(0,j+1).filter(x=>x).length+'</strong></div>').reverse().slice(0,3).join(''):'<div class="desc mid">아직 득점 기록이 없어요.</div>')
}
function result(s){
let [a,b]=finalScore
return top('경기 결과',btn('p:calendar','일정 보기','action compact'))+'<div class="arena"><span class="eyebrow">FULL TIME</span><div class="row mid" style="margin:20px 0 10px">'+kit(0,'A')+'<span class="big" style="margin:0 13px">'+a+' : '+b+'</span>'+kit(1,'B')+'</div><h2 class="g">'+(a===b?'무승부':(a>b?'A팀':'B팀')+' 승리')+'</h2><div class="divider"></div><div class="kicker">12월 26일 (토) · 잠실 풋살파크</div></div>'+title('오늘의 MVP','pickmvp',mvp<0?'선택하기':'변경')+btn('pickmvp','<div class="cupArt"></div><div class="grow"><h3>'+(mvp>=0?order[mvp]:hasPlayed?'MVP를 선택해 주세요':order[0])+'</h3><small>'+(mvp>=0?((mvp<5?'A':'B')+'팀 · 선정 완료'):hasPlayed?'참석자 중 한 명을 고를 수 있어요.':'A팀 · 선정 완료')+'</small></div>'+icon('chevron-right'),'accountline')+title('경기 요약')+block(strip('timer','경기 시간','','',playedTime===null?'12분':tick(playedTime))+strip('users','참석 인원','','','10명')+strip('target','총 득점','','',a+b+'골'))+endBtn('p:newpay','이 경기 정산하기','wallet')
}
function newpay(s){
return top('정산 만들기','',back('pay'))+banner('<span class="eyebrow">MATCH FEE</span><h2 style="margin:10px 0 5px">12월 26일 자체전</h2><span class="kicker">잠실 풋살파크 A구장 · 참석 10명</span>')+field('정산 이름','paytitle',s.paytitle??'12월 구장비')+field('총 금액 (원)','totalfee',s.totalfee??150000,'금액 입력','number')+title('정산 대상')+block(strip('users','경기 참석자 전원','10명 · 균등 분할')+strip('landmark','입금 계좌',esc(bank)+' 000-0000-0000','p:bankform'))+'<div class="panel between inset"><b>1인당 금액</b><strong class="amount g fee" style="font-size:20px">'+estimate(Number(s.totalfee??150000))+'</strong></div><div class="splitInfo">'+formula(Number(s.totalfee??150000))+'</div>'+endBtn('makebill','정산 요청하기','send')
}
function nopay(){
return top('정산',btn('bill','지난 내역','action compact'))+'<div class="scene"><div class="walletArt"></div>'+lead('진행 중인 정산이 없어요','경기가 끝나면 참석 명단을 불러와<br>구장비를 나눌 수 있어요.')+main('p:newpay','정산 만들기','plus')+'</div>'+title('정산하는 방법')+block(strip('users','참석자 확인','경기 명단에서 정산 대상을 확인해요.')+strip('calculator','구장비 입력','1인당 금액을 자동으로 계산해요.')+strip('check-check','입금 확인','미납자에게만 알림을 보낼 수 있어요.'))
}
let joinRequired=true,teamTitle='킥데이 FC',region='서울 성동구',assist=new Set([0]),removed=new Set()
function rosterList(q){
return people.concat(approvedPeople).map((name,j)=>name.includes(q.trim())&&!removed.has(j)?btn('manageuser:'+j,face(j)+'<div class="grow"><strong>'+name+'</strong></div><span class="chip '+(j===9?'yes':assist.has(j)?'lilac':'')+'">'+(j===9?'팀장':assist.has(j)?'총무':'멤버')+'</span><span class="subtle">'+icon('ellipsis')+'</span>','line short'):'').join('')||'<div class="desc mid">일치하는 멤버가 없어요.</div>'
}
function roster(s){
return top('멤버 관리',btn('p:invitepage','초대','action compact main'),back('team'))+'<input aria-label="멤버 검색" data-f="memberQ" value="'+esc(s.memberQ||'')+'" placeholder="이름으로 검색">'+title('전체 멤버 <span class="lav">'+(10+approvedCount-removed.size)+'</span>')+'<div class="rosterlist">'+rosterList(s.memberQ||'')+'</div>'
}
function manage(s){
return top('팀 설정','',back('team'))+'<div class="row mid" style="padding:12px"><div class="crest" style="width:70px;height:78px">KD</div></div>'+field('팀 이름','teamTitle',s.teamTitle??teamTitle)+field('주 활동 지역','region',s.region??region)+title('팀 관리','p:regionsearch','지역 찾기')+block(strip('users','멤버와 역할','','p:roster')+strip('link','초대 코드','','p:invitepage')+rowBtn('가입 승인','팀장이 승인하면 가입돼요.','join',s.join??joinRequired))+'<div class="inset">'+block(strip('calendar-days','정기 경기','매주 토요일 오후 8시','p:create'))+'</div>'+endBtn('saveteam','변경 사항 저장')
}
function news(){
return top('알림',btn('read','모두 읽음','sub'),back('home'))+title('오늘')+block(strip('wallet','12월 구장비 입금 확인','확인 대기 '+count(1)+'건 · 10분 전','p:pay',seen?'':'<span class="g">●</span>')+strip('megaphone','새 공지가 올라왔어요','경기 준비물 안내 · 1시간 전','p:post',seen?'':'<span class="g">●</span>')+strip('calendar-days','참석 여부를 알려 주세요','12월 26일 자체전 · 3시간 전','p:detail'))+title('이번 주')+block(strip('user-plus','팀원이 합류했어요','윤서진 님 · 12월 23일','p:roster')+strip('timer','토요일 경기 시간이 확정됐어요','팀 경기 일정 · 12월 22일','p:detail')+strip('check-check','11월 정산이 완료됐어요','12월 21일','bill'))+endBtn('p:settingspage','알림 설정','settings')
}
function post(s){
return top('팀 공지','',back('news'))+'<div><span class="chip lilac">경기 준비물</span></div>'+lead('토요일은 흰색 상의<br>챙겨 주세요')+'<div class="row inset">'+face(9)+'<strong>김범준</strong><small>팀장 · 12월 24일</small></div><div class="divider"></div><div class="post">이번 주 토요일 자체전은 흰색 상의를 입고 진행해요. 조끼는 제가 챙겨 갈게요.<br><br>팀을 나누고 바로 시작할 수 있게 <strong class="g">오후 7시 50분</strong>까지 A구장 입구에 모여 주세요!</div>'+banner('<div class="eyebrow">NEXT MATCH</div><h2 style="margin:10px 0">12월 26일 (토) 20:00</h2><span class="kicker">잠실 풋살파크 A구장</span><div class="inset">'+btn('p:detail','경기 상세 보기'+icon('chevron-right'),'action compact')+'</div>')+endBtn('readpost',s.readPost?'확인 완료':'공지 확인했어요','check')
}
function invitepage(){
return top('팀원 초대','',back('team'))+'<div class="scene" style="padding:15px 0"><div class="crest" style="margin:0 auto 16px">KD</div>'+lead(esc(teamTitle),'함께 뛸 팀원에게 코드를 전달해 주세요.')+'<div class="pin"><div class="eyebrow">TEAM INVITE</div><div class="code" style="user-select:all">SAMPLE-01</div><div class="row mid">'+btn('copy',icon('copy')+'코드 복사','action compact main')+'</div></div></div>'+block(strip('log-in','가입 방법','내 팀에서 초대 코드를 입력해요.')+strip('shield-check','가입 승인',joinRequired?'팀장이 가입 신청을 확인해요.':'초대 코드로 바로 가입할 수 있어요.'))+endBtn('p:roster','멤버 관리','users')
}
let prefs={noti:true,paynoti:true,geo:false}
function profile(){
return top('마이페이지',btn('p:settingspage',icon('settings'),'ico','설정'),back('team'))+banner('<div class="mid"><div class="bubble">김</div><h2>김범준</h2><div class="kicker" style="margin-top:4px">kickday@example.com</div></div><div class="divider"></div><div class="between"><strong>'+esc(teamTitle)+'</strong><span class="chip yes">팀장</span></div>')+title('나의 활동')+block(strip('shield','내 팀','2개 팀에 참여 중','p:myteams')+strip('calendar-days','참석 일정','','p:calendar')+strip('wallet','정산 내역','','p:pastpay'))+title('관리')+block(strip('settings','앱 설정','','p:settingspage')+strip('sliders-horizontal','팀 설정','','p:manage'))+'<div class="grow"></div>'+btn('p:login',icon('log-out')+'로그아웃','sub mid full short')
}
function settingspage(){
return top('설정','',back('profile'))+title('알림')+block(rowBtn('경기와 공지','새 일정과 팀 소식을 받아요.','noti',prefs.noti)+rowBtn('정산 알림','정산 요청과 입금 확인을 알려요.','paynoti',prefs.paynoti))+title('접근 권한')+block(rowBtn('위치 사용','가까운 풋살장을 찾을 때만 사용해요.','geo',prefs.geo))+title('서비스 정보')+block(strip('file-text','이용약관','','terms')+strip('shield-check','개인정보처리방침','','privacy')+strip('info','앱 버전','','','1.0.0'))+'<div class="grow"></div>'+btn('p:deletion','회원 탈퇴','red short full')
}
function myteams(){
return top('내 팀','',back('profile'))+title('활동 중인 팀')+banner('<div class="row"><div class="crest">KD</div><div class="grow"><h2>'+esc(teamTitle)+'</h2><span class="kicker">팀장 · '+esc(region)+'</span></div>'+icon('check')+'</div><div class="divider"></div>'+btn('p:team','팀 홈 보기'+icon('chevron-right'),'full'))+title('다른 팀')+block(strip('shield','서울 조기축구회','멤버 · 서울 광진구','otherteam'))+title('팀 가입')+field('초대 코드','code','','초대 코드 입력')+'<div class="inset">'+main('request','가입 신청')+'</div><div class="grow"></div>'+btn('newteam',icon('plus')+'새 팀 만들기','action fix')
}
function signupform(s){
return top('이메일 회원가입','',back('login'))+lead('킥데이에서 만나요','팀원들에게 보여 줄 이름을 입력해 주세요.')+field('이름','username',s.username||'','이름 또는 닉네임')+'<span class="field">이메일</span><div class="panel">kickday@example.com</div><span class="field">비밀번호</span><div class="panel">••••••••••</div><small style="margin-top:7px">미리보기용 계정이에요.</small>'+title('약관 동의','p:termsdoc','약관 보기')+block(rowBtn('이용약관 동의','필수','termsAgree',s.termsAgree)+rowBtn('개인정보 수집 및 이용','필수','privacyAgree',s.privacyAgree))+endBtn('joinapp','가입하고 시작하기')
}
function permissions(){
return top('시작하기',btn('p:home','건너뛰기','sub'))+'<div style="margin:30px 0 7px">'+badge('shield-check')+'</div>'+lead('필요한 권한을 선택해 주세요','둘 다 선택 사항이에요. 나중에 설정에서 바꿀 수 있어요.')+'<div class="stack">'+['noti','geo'].map((k,j)=>'<div class="panel"><span class="mark">'+icon(j?'map-pin':'bell')+'</span>'+rowBtn(j?'위치':'알림',j?'주변 풋살장을 거리순으로 확인해요.':'경기 시간과 정산 소식을 받아요.',k,prefs[k])+'</div>').join('')+'</div>'+endBtn('p:home','킥데이 시작하기','arrow-right')
}
function empty(){
return '<div class="between top">'+brand+bell()+'</div><div class="scene">'+'<div class="miniCourt" aria-hidden="true"></div>'+lead('첫 경기를 잡아 볼까요?','시간만 정해도 참석 투표를 시작할 수 있어요. 구장은 나중에 골라도 돼요.')+main('p:create','경기 만들기','plus')+'</div>'+title('팀 준비')+block(strip('user-plus','팀원 초대','초대 코드를 전달해 보세요.','p:invitepage')+strip('shield','팀 설정','팀 이름과 지역을 확인해 보세요.','p:manage')+strip('calendar-days','정기 경기','매주 같은 시간에 반복해요.','p:create'))
}
function offline(){
return '<div class="between top">'+brand+'<span class="chip wait">'+icon('wifi-off')+'오프라인</span></div><div class="panel" style="background:#332e27"><strong class="amber">인터넷 연결이 끊겼어요</strong><p style="margin:6px 0 10px;font-size:13px">오전 9시 40분에 저장한 일정을 보고 있어요. 다시 연결하면 투표할 수 있어요.</p>'+btn('reconnect',icon('refresh-cw')+'다시 연결','action compact')+'</div>'+title('저장된 경기')+banner('<span class="stamp">D-2</span><div class="metric" style="margin:14px 0">20:00</div><b>12월 26일 (토)</b><div class="kicker" style="margin-top:5px">잠실 풋살파크 A구장</div>')+title('다음 일정')+block(strip('calendar-days','12월 28일 (월) 09:00','성수 하이파이브 2구장')+strip('calendar-days','12월 31일 (목) 20:00','잠실 풋살파크 A구장'))
}
function error(){
return '<div class="top between">'+brand+'</div><div class="scene">'+badge('cloud-off')+lead('일정을 불러오지 못했어요','잠시 후 다시 시도해 주세요.<br>저장해 둔 일정은 지금도 볼 수 있어요.')+main('retry','다시 시도','refresh-cw')+btn('p:offline','저장된 일정 보기','sub full short','','margin-top:8px')+'</div><div style="height:52px"></div>'
}
const nav=p=>'<div class="foot">'+[['home','house','홈'],['discover','calendar-check','경기'],['clubpanel','users','팀'],['feesummary','wallet','정산'],['player','user-round','내 정보']].map(([a,i,n])=>btn('p:'+a,(a==='match'?'<span class="play">'+icon(i)+'</span>':icon(i))+n,(p===a?'active':''))).join('')+'</div>'
const back=(to='calendar')=>btn('p:'+to,icon('chevron-left'),'ico','뒤로 가기')
const top=(title,end='',start='')=>'<div class="top between"><div class="row">'+start+'<h1>'+title+'</h1></div>'+end+'</div>'
const bell=()=>btn('p:news',icon('bell'),'ico'+(seen?'':' dot'),'알림')
const title=(t,a='',link='전체 보기')=>'<div class="headrow between"><h2>'+t+'</h2>'+(a?btn(a,link+icon('chevron-right'),'more'):'')+'</div>'
const tabs=(a,items,n)=>'<div class="tabs">'+items.map((t,j)=>btn(a+':'+j,t,j===n?'sel':'')).join('')+'</div>'
function gameLine(j){
const g=games[j],n=accepted(g),date=new Date(g.date+'T12:00:00')
return btn('game:'+j,'<div class="date num">'+(g.date.slice(0,7)!==now.slice(0,7)?(date.getMonth()+1)+'/':'')+pad(date.getDate())+'<small>'+week[date.getDay()]+'요일</small></div><div class="grow"><b class="num">'+g.time+'</b> <small style="display:inline;margin-left:3px">'+g.type+'</small><small>'+esc(g.loc)+'</small></div><div class="right"><span class="chip '+(g.mine===0?'yes':n>=g.total?'':g.mine<0?'wait':styles[g.mine])+'">'+(g.mine===0?'참석':n>=g.total?'정원 마감':g.mine<0?'투표하기':options[g.mine])+'</span><small style="display:block;margin-top:3px">'+n+' / '+g.total+'명</small></div>','line')
}
function vote(j,override){
const g=override===undefined?games[j]:{...games[j],mine:override},n=accepted(g)
return '<div class="row" aria-live="polite"><strong>참석 <span class="g num" style="font-size:18px;margin-left:4px">'+n+'</span><small> / '+g.total+'명</small></strong><div class="faces">'+people.slice(0,Math.min(n,4)).map((_,i)=>face(i)).join('')+(n>4?'<span class="face" style="background:var(--raised);color:#fff">+'+(n-4)+'</span>':'')+'</div></div><div class="buttons">'+options.map((t,k)=>btn('vote:'+j+':'+k,(g.mine===k?icon('check'):'')+t,'action '+(g.mine===k||g.mine<0&&k===0?'main':''))).join('')+'</div>'
}
const notices=()=>'<div class="panel notices">'+btn('p:pay','<span class="square lilac">'+icon('wallet')+'</span><span class="grow">'+esc(billName)+' '+(count(1)?'입금 확인 <span class="g">'+count(1)+'건</span>':'정산 현황')+'</span><span class="sub">'+icon('chevron-right')+'</span>','notice')+btn('p:post','<span class="square yes">'+icon('megaphone')+'</span><span class="grow">토요일은 흰색 상의 챙겨 주세요</span><span class="sub">'+icon('chevron-right')+'</span>','notice')+'</div>'
function home(){
let ids=ordered(),j=ids[0],g=games[j],n=Math.round((Date.parse(g.date)-Date.parse(now))/86400000)
return '<div class="top between">'+brand+'<div class="row">'+btn('p:myteams',esc(teamTitle)+icon('chevron-down'),'teamname')+bell()+'</div></div><div class="hero"><div class="proball" aria-hidden="true"></div><div class="row"><span class="chip d">'+(n?'D-'+n:'오늘')+'</span><strong>'+dlabel(g.date)+'</strong><span class="sub" style="color:var(--dim);font-size:12px">'+g.type+'</span></div>'+btn('game:'+j,g.time,'time num','다음 경기 상세 '+g.time)+'<div class="where row">'+icon('map-pin')+'<span>'+esc(g.loc)+'</span></div><div class="divider"></div>'+vote(j)+'</div>'+title('팀 소식','p:news')+notices()+title('다음 일정','p:calendar','일정 보기')+ids.slice(1,3).map(gameLine).join('')
}
function calendar(s){
const ym=s.year+'-'+pad(s.month+1)+'-',start=new Date(s.year,s.month,1).getDay(),end=new Date(s.year,s.month+1,0).getDate(),list=ordered().filter(j=>games[j].date.startsWith(s.day||ym))
let days=[...week].map(w=>'<div class="wd">'+w+'</div>').join('')+'<div></div>'.repeat(start)
for(let i=1;i<=end;i++){
const date=ym+pad(i),isGame=games.some(g=>g.date===date)
days+=btn('date:'+date,'<span class="'+(s.day===date?'chosen':date===now?'today':'')+'">'+i+'</span>',isGame?'game':'',dlabel(date)+(isGame?' 경기 있음':''))
}
return top('일정',btn('p:create',icon('plus')+'경기 만들기','action compact main'))+'<div class="panel month"><div class="between"><div class="row"><h2>'+s.year+'년 '+(s.month+1)+'월</h2>'+btn('today','오늘','chip')+'</div><div class="row">'+btn('prev',icon('chevron-left'),'arr','이전 달')+btn('next',icon('chevron-right'),'arr','다음 달')+'</div></div><div class="days">'+days+'</div></div>'+title((s.day?dlabel(s.day):'예정 경기')+' <span class="g">'+list.length+'</span>',s.day?'all':'','한 달 보기')+(list.length?list.map(gameLine).join(''):'<div class="mid sub" style="padding:25px 0">예정된 경기가 없어요.</div>'+(s.day&&s.day>=now?btn('p:create','이날 경기 만들기','action compact full'):''))
}
function create(s){
return top('경기 만들기',btn('p:calendar','취소','sub'))+'<div class="row" style="align-items:end"><label style="width:56%"><span class="field" style="margin-top:0">날짜</span><input aria-label="날짜" type="date" min="'+now+'" data-f="date" value="'+s.date+'"></label><label class="grow"><span class="field" style="margin-top:0">시작 시간</span><input aria-label="시작 시간" type="time" data-f="time" value="'+s.time+'"></label></div><div class="field">경기 유형</div>'+tabs('type',['자체전','대외전'],s.type)+'<div class="between" style="margin:18px 0 8px"><strong>장소</strong><label class="row sub"><input type="checkbox" data-f="later" '+(s.later?'checked':'')+'>장소 미정</label></div><div class="newinput"><input data-f="loc" aria-label="구장명 또는 주소" placeholder="구장명 또는 주소 입력" maxlength="36" value="'+esc(s.loc)+'" '+(s.later?'disabled':'')+'>'+btn('p:venue',icon('search'),'ico','구장 찾기')+'</div>'+(!s.later?btn('recent',icon('history')+'최근 이용한 잠실 풋살파크 A구장','sub left full','','margin-top:11px;--size:15px'):'')+'<div class="field">참석 투표 마감</div>'+tabs('deadline',['2일 전','1일 전','직접 설정'],s.deadline)+(s.deadline===2?'<input type="datetime-local" data-f="custom" style="margin-top:8px" aria-label="직접 마감 설정" value="'+(s.custom||'')+'">':'')+'<label class="row panel" style="margin:18px 0"><div class="grow"><h3>매주 같은 요일에 반복</h3><small>이번 경기 포함 총 12회</small></div><input data-f="repeat" type="checkbox" '+(s.repeat?'checked':'')+'></label><div class="grow"></div>'+btn('save','경기 만들고 알림 보내기','action fix main')+'<small class="mid" style="margin-top:9px">팀원 전체에게 경기 일정을 알려요</small>'
}
function pay(s){
const p=count(2),k=s.filter,ids=paid.map((v,j)=>j).filter(j=>paid[j]===k)
const sum=received(),percent=Math.floor(100*sum/chosenFee)
return top('정산',btn('p:newpay',icon('plus')+'새 정산','action compact'))+'<div class="billbox"><span class="walletArt"></span><h3>'+esc(billName)+'</h3><div style="margin:6px 0 2px"><span class="money">'+won(sum)+'</span></div><div class="feefoot">총 '+won(chosenFee)+' 중 입금 확인</div>'+progress(percent)+'<div class="between"><small>'+p+'명 완료 · 전체 10명</small><strong class="g">'+percent+'%</strong></div></div>'+btn('account',icon('landmark')+'<span class="grow"><strong>정산 계좌</strong><small>'+esc(bank)+' · 김범준</small></span>'+icon('chevron-right'),'accountline')+title('납부 현황','p:pastpay','지난 내역')+tabs('filter',[1,0,2].map(v=>status[v]+' '+count(v)),[1,0,2].indexOf(k))+'<div style="margin-top:7px">'+(ids.map(j=>'<div class="line payerline">'+face(j)+'<div class="grow"><b>'+people[j]+'</b><small>'+won(share(j))+'</small></div>'+(k===2?'<span class="g row">'+icon('check')+'완료</span>':btn('confirm:'+j,k===1?'입금 확인':'납부 처리','action compact '+(k===1?'main':'')))+'</div>').join('')||'<div class="mid desc" style="margin:25px 0">'+(p===10?'모두 납부했어요.':'해당하는 팀원이 없어요.')+'</div>')+'</div>'+space+(count(0)?btn('remind',icon('bell')+'미납 '+count(0)+'명에게만 알림 보내기','action fix','','margin-top:12px'):statusbar(p===10?'정산 완료':'미납자가 없어요.'))
}
function members(q){
return people.map((p,j)=>!removed.has(j)&&p.includes(q.trim())?btn('member:'+j,face(j)+'<div class="grow"><b>'+p+'</b>'+(j===9?' <small style="display:inline">나</small>':'')+'</div>'+(j===9?'<span class="chip yes">팀장</span>':assist.has(j)?'<span class="chip lilac">총무</span>':'<small>멤버</small>')+icon('chevron-right'),'line'):'').join('')||'<div class="mid sub" style="padding:20px">일치하는 멤버가 없어요.</div>'
}
function team(s){
return top('팀',btn('p:profile',icon('circle-user-round')+'내 정보','action compact'))+'<div class="panel"><div class="row"><div class="crest">KD</div><div class="grow"><h3 style="overflow-wrap:anywhere">'+esc(teamTitle)+'</h3><small>'+esc(region)+' · 멤버 '+(10+approvedCount-removed.size)+'명</small></div>'+btn('p:manage',icon('settings'),'ico','팀 설정')+'</div><div class="divider"></div><div class="between"><div><small>초대 코드</small><h3 style="letter-spacing:.04em">SAMPLE-01</h3></div>'+btn('p:invitepage',icon('user-plus')+'팀원 초대','action compact main')+'</div></div>'+title('팀 멤버 <span class="lav">'+(10+approvedCount-removed.size)+'</span>','p:roster','관리')+'<input data-f="search" placeholder="멤버 이름 검색" aria-label="멤버 이름 검색" value="'+esc(s.search)+'"><div class="memberlist" style="margin-top:6px">'+(s.allMembers||s.search?members(s.search):members('').split('</button>').filter(t=>t).slice(0,5).map(t=>t+'</button>').join(''))+'</div>'
}
const tick=t=>pad(Math.floor(t/60))+':'+pad(t%60)
let sec=444,running=false,score=[2,1],done=false,order=people.slice()
function login(){
return '<div class="proball" aria-hidden="true"></div>'+brand+'<h1 style="margin:21px 0 30px;font-size:24px">우리 팀의 <span class="g">매주 그 시간</span></h1>'+btn('p:emailin',icon('mail')+'이메일로 로그인','action fix main')+btn('p:socialin','간편 로그인'+icon('chevron-right'),'action fix')+'<div class="row" style="margin:21px 0 38px;gap:16px">'+btn('p:forgot','비밀번호 찾기','sub')+'<span style="color:#424a4f">|</span>'+btn('p:signupform','이메일 회원가입','sub')+'</div><small>로그인하면 이용약관과<br>개인정보처리방침에 동의하게 됩니다.</small>'
}
const orb='<div class="proball" aria-hidden="true"></div>'
const space='<div class="grow"></div>',spacer='<div class="inset"></div>',hr='<div class="sectionline"></div>'
const desc=t=>'<div class="desc">'+t+'</div>', hint=t=>'<div class="hint">'+t+'</div>',statusbar=t=>'<div class="pop">'+icon('check-circle')+t+'</div>'
const fixedField=(l,t,ic='')=>'<div class="field">'+l+'</div><div class="readonly">'+(ic?icon(ic):'')+t+'</div>'
const progress=x=>'<div class="bar"><div style="width:'+x+'%"></div></div>'
const actions3=arr=>'<div class="three">'+arr.map(([i,t,a])=>btn(a,icon(i)+t)).join('')+'</div>'
const heading=()=>'<div class="framehead">'+brand+'<div class="row">'+btn('p:myteams',esc(teamTitle)+icon('chevron-down'),'teamname')+bell()+'</div></div>'
const fallback=(ic,h,t,act,l)=>'<div class="scene">'+badge(ic)+lead(h,t)+main(act,l)+'</div>'
const sample='<span class="chip">미리보기 계정</span>'
const choices=(i,n,t,a,yes)=>btn(a,'<span class="mark">'+icon(i)+'</span><div class="grow"><b>'+n+'</b><small>'+t+'</small></div>'+icon(yes?'circle-check':'chevron-right'),'choice left full '+(yes?'on':''))
function onboard(s){
const j=Number(s.page.slice(-1))-1
const headings=['우리 팀 풋살 일정,<br><span class="g">한눈에.</span>','코드 하나로<br><span class="g">팀원 초대 끝.</span>','다음 경기는<br><span class="g">언제, 어디서?</span>','오늘은<br><span class="g">누구랑 한 팀?</span>','구장비는<br><span class="g">얼마씩 낼까요?</span>','우리 팀의<br><span class="g">매주 그 시간.</span>']
const lines=['경기 일정부터 참석 투표와 정산까지<br>킥데이에서 함께 관리해요.','팀을 만들고 초대 코드를 공유하면<br>팀원들이 바로 참여할 수 있어요.','시간과 장소를 한 번에 확인하고<br>바로 참석 여부를 알려 주세요.','참석 명단으로 두 팀을 나눠요.<br>다시 섞고 싶을 때도 한 번이면 돼요.','구장비와 인원을 입력하면<br>한 사람당 낼 돈이 바로 나와요.','이제 우리 팀을 만나러 가요.']
const art=[orb,orb.replace('proball','proball with-code')+'<div class="mini between"><div><small>킥데이 FC</small><h2>SAMPLE-01</h2></div><span class="mark">'+icon('copy')+'</span></div>',banner('<div class="between"><span class="stamp">D-2</span>'+icon('calendar-days')+'</div><div class="bigprice number">20:00</div><h3>12월 26일 (토)</h3><div class="kicker">잠실 풋살파크 A구장</div>'+hr+'<div class="between"><strong>참석 9 / 10명</strong><div class="faces">'+[0,1,2,3].map(face).join('')+'</div></div>'),pitch(),banner('<span class="eyebrow">12월 구장비</span><div class="bigprice">150,000원</div><div class="between">참석 인원 <strong>10명</strong></div>'+hr+'<div class="between">한 사람당 <h2 class="g">15,000원</h2></div>'),orb]
return '<div class="framehead"><strong class="counter">'+pad(j+1)+' / 06</strong>'+btn('p:login','건너뛰기','sub')+'</div>'+space+'<div class="introart">'+art[j]+'</div><div class="mid">'+lead(headings[j],lines[j])+'</div>'+space+'<div class="steps">'+lines.map((_,k)=>'<span class="'+(j===k?'cur':'')+'"></span>').join('')+'</div>'+main(j<5?'p:intro'+(j+2):'p:permissions',j<5?'다음':'시작하기',j===5?'arrow-right':'')
}
function auth(s){
let p=s.page
if(p==='splash')return '<div class="scene"><div class="introart">'+orb+'</div><div class="brand wideword"><i class="kmark"></i>Kickday</div></div>'+btn('p:intro1','시작하기'+icon('arrow-right'),'sub full short')
if(p==='loading')return '<div class="scene">'+brand+'<div class="loader"></div><small>팀 일정을 불러오고 있어요</small></div>'
if(p==='emailin')return top('이메일 로그인','',back('login'))+spacer+lead('다시 만나 반가워요')+fixedField('이메일','kickday@example.com','mail')+fixedField('비밀번호','••••••••••','lock')+btn('p:forgot','비밀번호를 잊으셨나요?','sub short')+endBtn('p:home','로그인')+btn('p:signupform','이메일로 회원가입','sub short')
if(p==='socialin')return top('간편 로그인','',back('login'))+'<div class="scene"><div class="introart">'+orb+'</div>'+lead('어떤 계정으로 시작할까요?')+spacer+'<div class="socialrow">'+[['카카오','K','#ffe018','#271d10'],['네이버','N','#04c75c','#fff'],['Google','G','#fff','#4080ed']].map(([t,l,b,c])=>btn('p:teamstart','<span class="social" style="background:'+b+';color:'+c+'">'+l+'</span>'+t)).join('')+'</div></div>'+btn('p:emailin','이메일로 로그인','action fix')
if(p==='forgot')return top('비밀번호 찾기','',back('emailin'))+spacer+'<span class="nmark">'+icon('mail')+'</span>'+lead('재설정 링크를 보내드려요','가입한 이메일 주소를 확인해 주세요.')+fixedField('이메일','kickday@example.com','mail')+hint('메일이 보이지 않으면 스팸함도 확인해 주세요.')+endBtn('p:resetpw','재설정 링크 받기')
return top('비밀번호 재설정','',back('forgot'))+spacer+'<span class="nmark">'+icon('key-round')+'</span>'+lead('새 비밀번호를 정해 주세요')+fixedField('새 비밀번호','••••••••••••','lock')+fixedField('새 비밀번호 확인','••••••••••••','lock')+statusbar('비밀번호가 일치해요')+endBtn('p:emailin','변경하고 로그인하기')
}
function club(s){
let p=s.page
return top('내 팀 시작하기','',back('login'))+spacer+lead('어떻게 시작할까요?','팀에서 받은 코드가 있다면 바로 참여하세요.')+choices('shield-plus','팀 만들기','우리 팀의 첫 일정을 등록해요.','p:makeclub',p==='makeclub')+choices('users','팀 참여하기','초대 코드를 입력해요.','p:joinclub',p==='joinclub')+(p==='makeclub'?field('팀 이름','club',s.club??'킥데이 FC')+field('활동 지역','area',s.area??'서울 성동구')+endBtn('openclub','팀 만들기'):p==='joinclub'?field('초대 코드','joincode',s.joincode??'SAMPLE-01')+'<div class="inset">'+block(strip('shield','킥데이 FC','서울 성동구 · 10명'))+'</div>'+endBtn('joincode','이 팀에 참여하기'):space+hint('팀을 만든 사람은 팀장이 돼요. 설정에서 다른 팀에도 참여할 수 있어요.'))
}
function desk(s){
let member=s.page==='memberhome'||s.page==='voted',v=s.page==='voted',j=ordered()[0],g=games[j]
let art=home().split('<div class="hero">')[1].split('<div class="headrow')[0]
if(v)art=art.replace(vote(j),vote(j,0))
if((v||g.mine===0)&&g.loc&&g.loc!=='장소 미정'){
art=art.replace(orb,btn('pitchinfo:'+j,'<span class="miniCourt" aria-hidden="true"></span><span class="viewTxt">구장 정보'+icon('chevron-right')+'</span>','venueBtn','구장 정보 보기'))
}
return heading()+'<div class="hero">'+art+(v?statusbar('참석으로 저장했어요. 다른 항목을 눌러 변경하세요.'):'')+(member?'':actions3([['calendar-plus','경기 만들기','p:create'],['users','참석 명단','p:poll'],['megaphone','공지 작성','p:compose']]))+title(member?'내가 확인할 소식':'팀 소식','p:news')+(member?block(strip('wallet',esc(billName)+' · '+won(share(2)),'내 납부 상태 보기','p:memberpay')+strip('megaphone','토요일은 흰색 상의 챙겨 주세요','','p:post')):notices())+title('다음 일정','p:calendar','전체 보기')+ordered().slice(1,member?3:2).map(gameLine).join('')
}
function homeState(s){
return heading()+(s.page==='homeerr'?'<div class="panel mid" style="padding:30px 14px">'+badge('cloud-off')+'<h2>경기를 불러오지 못했어요</h2>'+hint('네트워크를 확인하고 다시 시도해 주세요.')+main('p:home','다시 시도','refresh-cw')+'</div>':'<div class="panel" role="status" aria-label="경기 불러오는 중"><div class="sk" style="width:40%"></div><div class="sk" style="width:60%;height:45px;margin-top:18px"></div><div class="sk" style="width:75%"></div>'+hr+'<div class="sk" style="height:43px"></div><small>다음 경기를 불러오고 있어요</small></div>')+title('팀 소식','p:news')+notices()+title('바로가기')+block(strip('calendar-days','월간 일정','','p:calendar')+strip('users','팀 멤버','','p:roster'))
}
function calcases(s){
let m=calendar({...s,day:'2026-12-24'}).split('<div class="headrow')[0]
return m+title('12월 24일 (목)')+(s.page==='calempty'?fallback('calendar-plus','이날은 경기가 없어요','이 날짜로 경기를 만들 수 있어요.','ondate','경기 만들기'):fallback('cloud-off','일정을 확인할 수 없어요','날짜를 유지한 채 다시 불러올 수 있어요.','p:calendar','다시 불러오기'))
}
function booking(s){
return top('구장 예약 기록','',back('detail'))+banner('<span class="eyebrow">12월 26일 (토) · 20:00</span><h2 style="margin-top:15px">'+esc(games[0].loc)+'</h2>')+title('예약 상태')+tabs('book',['예약 전','예약 완료','확인 필요'],s.book??1)+field('구장비 (원)','cost',s.cost??150000,'금액','number')+field('예약자','booker',s.booker??'김범준')+field('메모','memo',s.memo??'조끼 대여 포함')+hint('팀에 예약 내용을 기록해요. 실제 구장 예약은 별도로 진행해 주세요.')+endBtn('recordbook','기록 저장')
}
function personalLive(s){
return top('매치데이','<span class="chip yes">팀원</span>')+'<div class="arena"><div class="between"><span class="stamp">LIVE</span><span class="kicker">자체전 · 5 vs 5</span></div><div class="row mid" style="margin:15px 0">'+kit(0,'A')+'<div class="big" style="margin:0 12px">'+score.join(' : ')+'</div>'+kit(1,'B')+'</div><span class="clock num">'+tick(sec)+'</span><small> 남음</small></div>'+title('내 팀 · B팀')+pitch()+hint('팀장이 기록한 점수와 남은 시간이 표시돼요.')
}
function memberPay(s){
return top('내 정산',btn('p:pastpay','지난 내역','action compact'))+'<div class="billbox"><div class="between"><strong>'+esc(billName)+'</strong><span class="chip wait">'+(paid[2]===2?'납부 완료':paid[2]?'확인 대기':'입금 전')+'</span></div><div class="bigprice">'+won(share(2))+'</div><small>총 '+won(chosenFee)+' · 10명 균등 분할</small>'+hr+(paid[2]===2?'<h3>입금이 확인됐어요.</h3>':paid[2]?'<h3>팀장의 입금 확인을 기다려 주세요</h3>':main('p:sendmoney','송금 방법 보기','arrow-up-right'))+'</div>'+title('입금 계좌')+block(strip('landmark',esc(bank)+' · 김범준','000-0000-0000 · 예시 계좌','account'))+title('정산 내역')+block(strip('calendar-days','12월 26일 자체전','잠실 풋살파크 A구장','p:detail')+strip('users','참석자 10명','','','1인당 '+won(share(2))))+(paid[2]===0?hint('송금 후 입금 사실을 알려 주세요. 팀장이 확인하면 납부 완료로 바뀌어요.'):'')
}
function pastpay(){
return top('지난 정산','',back('pay'))+banner('<span class="eyebrow">2026년 하반기</span><div class="bigprice">575,000원</div><span class="kicker">완료된 정산 4건</span>')+['11월','10월','9월'].map((t,k)=>title(t)+block((k===2?[150000,135000]:[k===0?140000:150000]).map((x,j)=>strip('receipt-text',t+' '+(j?6:20)+'일 구장비',x.toLocaleString('ko-KR')+'원','','<span class="chip yes">완료</span>')).join(''))).join('')
}
let bank='킥데이은행',reported=false
const banks=['킥데이은행','카카오뱅크','토스뱅크','KB국민은행','신한은행','하나은행','우리은행','NH농협은행','IBK기업은행']
function bankList(q){return banks.map((b,j)=>b.includes(q)?btn('usebank:'+j,'<span class="face">'+b.slice(0,1)+'</span><div class="grow">'+b+'</div>'+(b===bank?icon('check'):''),'line'):'').join('')||hint('일치하는 은행이 없어요.')}
function bankform(){
return top('계좌 등록','',back('newpay'))+lead('입금받을 계좌를 확인해 주세요','정산을 요청하면 참여한 팀원에게 표시돼요.')+title('입금 은행')+block(strip('landmark',esc(bank),'','p:bankpick'))+fixedField('계좌번호','000-0000-0000')+fixedField('예금주','김범준')+hint('시안에서는 예시 계좌만 사용해요.')+endBtn('p:newpay','계좌 저장하고 돌아가기')
}
function publicteam(){
return top('우리 팀',btn('p:profile','내 정보','action compact'))+banner('<div class="row"><div class="crest">KD</div><div class="grow"><h3>'+esc(teamTitle)+'</h3><div class="kicker">'+esc(region)+' · 10명</div></div></div>'+hr+'<div class="between">내 역할 <strong>팀원</strong></div>')+title('팀 공지','p:posts')+block(strip('megaphone','경기 준비물 안내','12월 24일','p:post'))+title('함께 뛰는 멤버')+'<input data-f="search" placeholder="이름 검색" aria-label="이름 검색" value=""><div class="memberlist">'+members('').split('</button>').slice(0,4).map(x=>x+'</button>').join('')+'</div>'
}
function findmember(s){
return top('멤버 검색',btn('p:roster','닫기','sub'),back('team'))+'<div class="newinput"><input data-f="memberQ" aria-label="멤버 이름" placeholder="이름으로 검색" value="'+esc(s.memberQ||'')+'">'+btn('clearquery',icon('x'),'ico','검색어 지우기')+'</div>'+title('검색 결과')+'<div class="rosterlist">'+rosterList(s.memberQ||'')+'</div>'+(s.page==='membernone'&&s.memberQ&&!people.some(p=>p.includes(s.memberQ))?'<div class="scene">'+badge('search-x')+'<h2>다른 이름으로 찾아보세요</h2>'+hint('띄어쓰기나 이름을 확인해 주세요.')+btn('clearquery','검색어 지우기','action fix')+'</div>':'')
}
let messages=[]
function posts(){
return top('공지사항',btn('p:compose',icon('plus')+'작성','action compact main'),back('team'))+banner('<span class="stamp">고정 공지</span><h2 style="margin-top:14px">토요일은 흰색 상의 챙겨 주세요</h2>'+hint('김범준 · 12월 24일')+btn('p:post','공지 보기'+icon('chevron-right'),'action compact'))+title('팀 투표','p:pollform','투표 만들기')+block(strip('chart-no-axes-column','다음 주 희망 시간','8명 참여 · 투표 중','teamvote'))+title('지난 공지')+block(messages.map((m,k)=>strip('megaphone',esc(m.name),'방금 전','openpost:'+k)).join('')+strip('megaphone','12월 구장비 안내','12월 20일','p:pay')+strip('calendar-days','연말 경기 일정','12월 18일','p:calendar')+strip('shield','신규 팀원 소개','12월 13일','p:team'))
}
const areas=['서울 성동구','서울 강동구','서울 송파구','서울 광진구','경기 하남시']
const areaList=q=>areas.map((v,j)=>v.includes(q)?strip('map-pin',v,'','area:'+j):'').join('')||hint('일치하는 지역이 없어요.')
function regionsearch(s){
return top('활동 지역 찾기','',back('manage'))+'<input aria-label="활동 지역" placeholder="시·군·구로 검색" data-f="areaQ" value="'+esc(s.areaQ||'')+'">'+title('현재 활동 지역')+banner('<h2>'+esc(region)+'</h2><div class="kicker">킥데이 FC</div>')+title('지역 목록')+'<div class="group arealist">'+areaList(s.areaQ||'')+'</div>'
}
let survey={name:'다음 주 희망 시간',options:['토요일 오후 8시','일요일 오전 9시'],multi:false},picks=[]
const oldScreens={home,calendar,match,pay,team,login,profile,create,detail,poll,venue,ready,result,newpay,nopay,roster,manage,news,post,invitepage,settingspage,myteams,signupform,permissions,empty,offline,error}
const overlays={findfilters:['discover','tune'],openconfirm:['openpeople','enrol:0'],groundcard:['voted','pitchinfo:0'],termsdoc:['signupform','doc'],menu:['calendar','gameoptions'],venuedetail:['venue','venueinfo'],stuck:['match','resume'],sendmoney:['memberpay','paymethod'],bankpick:['bankform','bankdialog'],compose:['posts','postdialog'],pollform:['posts','survey'],deletion:['settingspage','bye'],nonews:['team','noalerts'],badnews:['team','failalerts']}
const init=page=>({...baseInit(page),modal:overlays[page]?.[1]||'',memberQ:page==='memberfind'?'준':page==='membernone'?'지훈':'',date:page==='editgame'?games[0].date:'2026-12-26',loc:['editgame','deadline'].includes(page)?games[0].loc:'',deadline:page==='deadline'?2:1,custom:'2026-12-25T18:00'})
const toPage={...oldScreens,home:desk,memberhome:desk,voted:desk,loading:auth,splash:auth,emailin:auth,socialin:auth,forgot:auth,resetpw:auth,teamstart:club,makeclub:club,joinclub:club,homeerr:homeState,homeload:homeState,calempty:calcases,calerror:calcases,booking,deadline:create,editgame:s=>create(s).replace('경기 만들기','경기 수정').replace('경기 만들고 알림 보내기','수정하고 알림 보내기').replace('data-a="save"','data-a="edit"'),livemember:personalLive,autoresult:s=>result(s).replace('FULL TIME','AUTO SAVE').replace('오늘의 MVP','오늘의 MVP').replace('이 경기 정산하기','결과 확인하기').replace('p:newpay','p:result').replace('경기 요약','경기 요약').replace('<div class="arena">','<div class="little" style="margin-bottom:12px">시간이 끝나 결과를 저장했어요. '+btn('scorefix','점수 수정','hot')+'</div><div class="arena">'),nomatch:()=>top('매치데이')+fallback('timer','오늘은 경기가 없어요','다음 경기는 12월 26일 토요일이에요.','p:detail','다음 경기 확인')+title('예정 경기')+gameLine(0)+gameLine(1),memberpay:memberPay,pastpay,bankform,memberteam:publicteam,memberfind:findmember,membernone:findmember,posts,regionsearch,settingerror:()=>top('팀 설정','',back('team'))+fallback('cloud-off','설정을 불러오지 못했어요','기존 설정은 그대로 유지돼요.','p:manage','다시 시도')+btn('p:team','팀 홈으로','sub short full')}
for(let i=1;i<=6;i++)toPage['intro'+i]=onboard
const publicSeed=[
['12월 26일 (토)','20:00','잠실 풋살파크 A구장','서울','킥데이 자체전',9,10,10000],
['12월 27일 (일)','19:00','천호 풋살존 B구장','서울','일요일 저녁 풋살',6,10,12000],
['12월 28일 (월)','21:00','하남 스타풋살','경기','월요 야간 매치',7,12,11000],
['12월 31일 (목)','20:00','길동 풋살센터','서울','연말 친선전',10,10,10000]]
let approvedPeople=[];let approvedCount=0,listings,likes,joined,requests,chatLog,adSaved
function clearPublic(){
listings=publicSeed.map(x=>x.slice());likes=new Set([1,2]);joined=new Set([1]);approvedPeople=[];requests=['김서진','박지호','유하린'];chatLog={};adSaved=false
}
clearPublic()
const ctop=(name,left='p:home',end='')=>'<div class="ctop">'+btn(left,icon('chevron-left'),'ico','뒤로')+'<h1>'+name+'</h1><div>'+end+'</div></div>'
const tags=txt=>'<span class="pTag">'+txt+'</span>'
const tabsX=(names,k,action)=>'<div class="xtabs">'+names.map((e,i)=>btn(action+':'+i,e,k===i?'on':'')).join('')+'</div>'
const courtArt='<div aria-hidden="true" class="miniCourt"></div>'
const pubsize=g=>g[6]/2+'v'+g[6]/2
const hasRoom=(g,j)=>g[5]+Number(joined.has(j))<g[6]
const pubcount=(g,j)=>g[5]+Number(joined.has(j))+'/'+g[6]
const markLike=j=>btn('likegame:'+j,icon('heart'),'fave '+(likes.has(j)?'saved':''),likes.has(j)?'관심 해제':'관심 등록')
const matchTile=(g,j)=>'<div class="mtile"><div class="night"></div>'+btn('pubopen:'+j,'<span class="ticket">'+(joined.has(j)?'참석 예정':hasRoom(g,j)?'모집중':'마감')+'</span><strong>'+esc(g[0])+' '+esc(g[1])+'</strong><span class="xloc">'+icon('map-pin')+esc(g[2])+'</span><span class="between">'+tags(pubsize(g))+'<span class="xloc">'+icon('user-round')+pubcount(g,j)+'</span></span>','tilebtn')+markLike(j)+'</div>'
function discovery(s){
let tab=s.ft??({savedgames:3,mygames:2}[s.page]??1), area=s.areaFilter||'서울·경기',day=s.dayFilter||'날짜',size=s.sizeFilter||'형식'
let list=listings.map((g,j)=>[g,j]).filter(([g,j])=>[true,hasRoom(g,j),joined.has(j),likes.has(j)][tab]&&(area==='서울·경기'||area===g[3])&&(day==='날짜'||g[0].startsWith(day))&&(size==='형식'||pubsize(g)===size)&&(!s.query||g[2].includes(s.query)||g[4].includes(s.query)))
if(s.page==='noresults'&&s.ft==null)list=[]
return ctop('경기 찾기','p:home',btn('querymodal',icon('search'),'ico','경기 검색'))+tabsX(['전체','모집중','내 참여','관심'],tab,'listtab')+'<div class="filterstrip">'+[area,day,size,'더보기'].map(t=>btn('tune',t+icon('chevron-down'))).join('')+'</div>'+(s.query?btn('cleanquery',esc(s.query)+icon('x'),'queryTag'):'')+(list.length?list.map(([g,j])=>matchTile(g,j)).join(''):fallback('search-x',tab===3?'관심 경기가 없어요':tab===2?'참석한 경기가 없어요':'조건에 맞는 경기가 없어요','전체 목록에서 경기를 다시 찾아보세요.','resetlist','전체 경기 보기'))+'<div class="grow"></div><div class="endadd">'+btn('p:publishgame',icon('plus')+'경기 등록','action main compact')+'</div>'
}
const xChoicePicker=(arr,key,val)=>'<div class="xchoices">'+arr.map((t,i)=>btn('pickopt:'+key+':'+t,t,val===t?'sel':'')).join('')+'</div>'
const draftfilters=s=>title('활동 지역')+xChoicePicker(['서울·경기','서울','경기'],'ra',s.ra||s.areaFilter||'서울·경기')+title('경기 날짜')+xChoicePicker(['날짜','12월 26일','12월 27일','12월 28일'],'rd',s.rd||s.dayFilter||'날짜')+title('경기 형식')+xChoicePicker(['형식','5v5','6v6'],'rs',s.rs||s.sizeFilter||'형식')
function publicDetail(s){
const j=s.listId??(s.page==='openchat'?1:0),g=listings[j],idx=s.subTab??({openinfo:1,openchat:2}[s.page]||0)
const cnt=g[5]+Number(joined.has(j))
let hero=ctop('경기 상세','p:discover',markLike(j))+'<div class="matchhero"><div class="night"></div><div class="xloc"><span class="ticket">'+(j<4?'D-'+[2,3,4,7][j]:'신규')+'</span><b>'+esc(g[0])+' '+esc(g[1])+'</b></div><h2>'+esc(g[4])+'</h2><div class="xloc">'+icon('map-pin')+esc(g[2])+'</div><div class="tagrow">'+tags(pubsize(g))+tags('남녀무관')+tags('친선 매치')+'</div></div>'+tabsX(['참여자 ('+pubcount(g,j)+')','정보','채팅'],idx,'pubtab')
let body=title('참여자 '+cnt+'명')+'<div class="attendlist">'+Array.from({length:cnt},(_,k)=>'<div class="attrow"><span class="headpic" style="background-position:'+((k+1)%3)*50+'% '+(Math.floor(((k+1)%9)/3)*50)+'%"></span><strong>'+esc(joined.has(j)&&k===cnt-1?'나':people[k%9])+'</strong>'+(k===0?'<small class="g">주최자</small>':'')+'<div class="grow"></div>'+tags(['FW','MF','DF','GK'][k%4])+'</div>').join('')+'</div>'
if(idx===1)body=block(strip('wallet','참가비','','',won(g[7]))+strip('clock','집합 시간','경기 시작 10분 전')+strip('shirt','준비물','풋살화 · 물 · 흰색 상의')+strip('map-pin','경기 장소',esc(g[2])))
if(idx===2)body=joined.has(j)?'<div class="conversation"><small>경기 채팅</small><div class="from">'+face(0)+'<span>경기 10분 전까지 모여 주세요!</span></div><div class="from">'+face(2)+'<span>흰색 상의 챙겨 갈게요.</span></div>'+(chatLog[j]||[]).map(m=>'<div class="mine">'+esc(m)+'</div>').join('')+'</div><div class="chatbar"><input data-f="chatText" aria-label="메시지" placeholder="메시지 입력" maxlength="120" value="'+esc(s.chatText||'')+'">'+btn('chatpost:'+j,icon('arrow-up'),'ico main','보내기')+'</div>':'<div class="tray">경기에 참석하면 채팅에 참여할 수 있어요.</div>'
return hero+body+((idx===2&&joined.has(j))?'':'<div class="grow"></div>'+(joined.has(j)?btn('withdraw:'+j,'참석 취소','action full secondary'):hasRoom(g,j)?main('enrol:'+j,'참석하기','check'):'<div class="tray mid">모집이 마감되었어요.</div>'))
}
const fieldX=(k,label,value,typ='text')=>'<label class="xfield">'+label+'<input aria-label="'+label+'" data-f="'+k+'" type="'+typ+'" value="'+esc(String(value??''))+'"></label>'
function publish(s){
return ctop('경기 등록','p:discover')+fieldX('gameTitle','경기 이름',s.gameTitle??'금요일 저녁 풋살')+fieldX('placeName','구장 이름',s.placeName??'잠실 풋살파크 A구장')+xChoicePicker(['서울','경기'],'zone',s.zone||'서울')+'<div class="xgrid">'+fieldX('pubDate','날짜',s.pubDate??'2027-01-08','date')+fieldX('pubTime','시작 시간',s.pubTime??'20:00','time')+'</div>'+title('경기 형식')+xChoicePicker(['5v5','6v6'],'kind',s.kind||'5v5')+fieldX('cost','1인 참가비 (원)',s.cost??'10000','number')+hint('경기 찾기에 공개되는 모집 글입니다.')+endBtn('pubsave','모집 시작하기','plus')
}
function clubpanel(s){
return ctop('팀 관리','p:home',bell())+title('내 팀')+'<div class="clubcard"><div class="row"><div class="clublogo"><i class="kmark"></i></div><div class="grow"><h2>'+esc(teamTitle)+'</h2><small>멤버 '+(10+approvedCount-removed.size)+'명</small></div>'+btn('p:manage',icon('settings'),'ico','팀 설정')+'</div><div class="buttons">'+btn('p:roster','팀원 관리','action compact')+btn('p:team','팀 정보','action compact')+btn('p:invitepage','초대하기','action compact')+'</div></div>'+title('팀 일정','p:calendar','더보기')+block(gameLine(ordered()[0]))+title('팀 운영')+block(strip('megaphone','팀 공지','','p:posts')+strip('user-round-plus','팀원 모집',adSaved?'모집 중':'','p:hiring')+strip('users','가입 신청','','p:applications',requests.length+'건'))+endBtn('p:match','매치데이 열기','timer')
}
function hiring(s){
return ctop('팀원 모집','p:clubpanel')+banner('<div class="xloc"><i class="kmark"></i><h2>'+esc(teamTitle)+'</h2></div>')+fieldX('areaName','활동 지역',s.areaName??'서울 송파구')+title('모집 포지션')+xChoicePicker(['전체','FW','MF','DF','GK'],'roleX',s.roleX||'전체')+fieldX('adTitle','모집 제목',s.adTitle??'토요일 저녁에 함께 뛸 분을 찾아요')+fieldX('memo','소개',s.memo??'실력에 관계없이 즐겁게 뛰어요.')+endBtn('advert','모집 글 등록','megaphone')
}
function applications(){
return ctop('가입 신청','p:clubpanel')+title('검토 대기 '+requests.length+'명')+(requests.length?requests.map((n,k)=>'<div class="panel applicant"><h3>'+esc(n)+'</h3><small>주말 저녁 · '+({'김서진':'FW','박지호':'GK','유하린':'DF'})[n]+'</small><div class="buttons">'+btn('decline:'+k,'거절','action')+btn('accept:'+k,'승인','action main')+'</div></div>').join(''):hint('검토할 신청이 없어요.'))
}
function costs(s){
const archive=s.page==='feearchive'
return ctop('정산','p:home',btn('p:bankform',icon('settings'),'ico','계좌 설정'))+tabsX(['이번 경기','내역'],archive?1:0,'costtab')+(archive?title('12월')+block(strip('calendar-days','12월 26일 · 자체전','비용 예상','p:feesummary','100,000원')+strip('wallet','12월 20일 · 자체전','입금 확인 중','p:pay','150,000원')+strip('circle-check','12월 12일 · 자체전','완료','p:pastpay','120,000원'))+title('11월')+block(strip('circle-check','11월 28일 · 대외전','완료','p:pastpay','180,000원')):'<div class="clubcard between"><div><h3>12월 26일 (토) 20:00</h3><small>잠실 풋살파크 A구장</small></div><span class="ticket">D-2</span></div>'+title('총 비용 <span class="g" style="float:right;margin-left:48px">100,000원</span>')+block(strip('goal','구장비','','','80,000원')+strip('package','공용비 (물·조끼 등)','','','10,000원')+strip('circle-ellipsis','기타','','','10,000원'))+title('1인 부담액')+banner('<span class="kicker">10명 참석 기준 · 예상</span><div class="metric">10,000원</div>')+endBtn('billstart','정산 만들기','wallet')) 
}
function player(){
return ctop('내 정보','p:home',btn('p:settingspage',icon('settings'),'ico','설정'))+'<div class="playercard"><div class="pavatar" aria-label="김범준"></div><div class="grow"><h2>김범준</h2><small>Lv. 4　킥데이 플레이어</small><div class="xp"><i></i></div><small class="right">1,250 / 2,000 XP</small></div></div><div class="xstats">'+[['goal','참여 경기','32회'],['target','득점','18골'],['shield','매칭 팀','5팀']].map(([ic,t,n])=>btn('p:records',icon(ic)+'<small>'+t+'</small><strong>'+n+'</strong>')).join('')+'</div>'+title('내 활동')+block(strip('chart-no-axes-column','기록 · 통계','','p:records')+strip('calendar-days','참여 경기','','p:mygames')+strip('heart','관심 경기','','p:savedgames'))+title('계정')+block(strip('circle-user-round','프로필과 팀 설정','','p:profile'))
}
function records(){
return ctop('기록 · 통계','p:player')+banner('<div class="kicker">누적 경기</div><div class="metric">32회</div><p>득점 18골　·　함께 뛴 팀 5팀</p>')+title('최근 6개월')+'<div class="xchart">'+[4,5,3,6,6,8].map((x,j)=>'<div><b>'+x+'</b><div style="height:'+x*15+'px"></div><small>'+(7+j)+'월</small></div>').join('')+'</div>'+title('최근 경기')+block(strip('goal','12월 20일 · 자체전','잠실 풋살파크','p:result','3 : 2')+strip('goal','12월 12일 · 자체전','성수 하이파이브','','2 : 2'))
}
function startdesk(s){
let part=desk(s),head=heading(),j=ordered()[0],g=games[j],member=['memberhome','voted'].includes(s.page)||s.member
let hero='<div class="hero">'+part.split('<div class="hero">')[1].split('</div></div>')[0]
let end=part.indexOf('<div class="buttons">'),stop=part.indexOf('</div></div>',end)+12
hero=part.slice(part.indexOf('<div class="hero">'),stop)
return '<div class="between framehead">'+brand+bell()+'</div><div class="hello">범준님,<br>오늘도 풋살 한 게임 어때요? <span class="tinyball"></span></div>'+hero+(s.page==='voted'?statusbar('참석으로 저장했어요. 코트를 누르면 구장 정보를 볼 수 있어요.'):'')+'<div class="quick">'+[['search','경기 찾기','discover'],['users','팀 관리',member?'memberteam':'clubpanel'],['circle-dollar-sign','정산',member?'memberpay':'feesummary'],['calendar-days','일정','calendar']].map(([ic,t,p])=>btn('p:'+p,icon(ic)+t)).join('')+'</div>'+btn(member?'p:post':'p:hiring','<span class="bicon">'+icon(member?'megaphone':'users-round')+'</span><span class="grow"><strong>'+(member?'토요일은 흰색 상의 챙겨 주세요':'지금, 함께할 팀원을 모집해보세요!')+'</strong><small>'+(member?'팀 공지 확인하기':'우리 팀에 딱 맞는 플레이어를 찾을 수 있어요.')+'</small></span>'+icon('chevron-right'),'ctaWide')+'<div class="links">'+btn('p:match',icon('timer')+'매치데이')+btn('p:poll',icon('users')+'참석 명단')+btn('p:posts',icon('megaphone')+'공지')+'</div>'
}

Object.assign(toPage,{home:startdesk,memberhome:startdesk,voted:startdesk,discover:discovery,savedgames:discovery,mygames:discovery,noresults:discovery,openpeople:publicDetail,openinfo:publicDetail,openchat:publicDetail,publishgame:publish,clubpanel,hiring,applications,feesummary:costs,feearchive:costs,player,records})
function sheet(s){
if(!s.modal)return ''
let [a,b]=s.modal.split(':'),j=Number(b),g=games[j],h='',body='',act=(label,code='close')=>'<div style="margin-top:20px">'+btn(code,label,'action main fix')+'</div>'
switch(a){
case 'pitchinfo':{
let area=['서울 송파구 잠실동','서울 성동구 성수동','서울 성동구 성수동','서울 성동구 성수동','서울 광진구 자양동'][spaces.indexOf(g.loc)]
h='구장 정보';body='<div class="miniCourt" aria-hidden="true"></div>'+banner('<h2>'+esc(g.loc)+'</h2>'+(area?'<div class="kicker" style="margin-top:6px">'+area+'</div>':''))+strip('calendar-days','경기 일시','','',dlabel(g.date)+' '+g.time)+strip('users','경기 유형','','',g.type+' · 정원 '+g.total+'명')+strip('car','주차 안내','','','구장에 문의')+act('확인')
break}
case 'tune':h='경기 필터';body=draftfilters(s)+act('필터 적용','applyfilter');break
case 'querymodal':h='경기 검색';body=fieldX('qterm','구장명 또는 경기 이름',s.qterm??s.query??'')+act('검색','applyquery');break
case 'enrol':case 'withdraw':{
 const k=Number(b||0),g=listings[k]
 h=a==='enrol'?'이번 경기에 참석할까요?':'참석을 취소할까요?'
 body=banner('<h2>'+esc(g[4])+'</h2><p>'+esc(g[0])+' '+esc(g[1])+'</p>')+strip('map-pin','장소',esc(g[2]))+strip('wallet','참가비','','',won(g[7]))+hint('참여 상태만 바뀌며 실제 결제는 진행되지 않아요.')+act(a==='enrol'?'참석 확정':'취소 확정','confirmgame:'+k+':'+a)
 break}
case 'pickmvp':h='오늘의 MVP 선택';body='<div class="mvpList">'+order.map((n,k)=>btn('award:'+k,kit(k>=5,k%5+1)+'<div class="grow">'+n+'</div><small>'+(k>=5?'B팀':'A팀')+'</small>'+(mvp===k?icon('check'):''),'line')).join('')+'</div>';break
case 'lineup':h='오늘의 팀 편성';body=pitch()+act('기록으로 돌아가기');break
case 'doc':h='이용약관';body='<small>구성 예시 · 정식 약관 아님</small>'+title('1. 서비스 이용')+desc('팀을 만들거나 초대 코드로 참여해 일정을 관리할 수 있어요.')+title('2. 팀 정보')+desc('팀원에게 공개되는 정보와 관리자의 역할을 이곳에서 안내해요.')+title('3. 이용 중단')+desc('탈퇴 방법과 팀 관리 권한의 변경 절차를 안내해요.')+act('가입 화면으로','p:signupform');break
case 'gameoptions':h='경기 관리';body=hint('12월 26일 (토) 20:00 · 자체전')+strip('pencil','경기 수정','','p:editgame')+strip('calendar-check','구장 예약 기록','','p:booking')+strip('users','참석자 보기','','p:poll')+hr+btn('cancelpreview',icon('trash-2')+'경기 취소','danger action fix');break
case 'cancelpreview':h='경기를 취소할까요?';body=desc('미리보기에서는 실제 일정이 변경되지 않아요.')+act('일정 유지','p:calendar')+btn('p:calempty','취소 화면 미리보기','red short full');break
case 'venueinfo':h='구장 정보';body='<div class="miniCourt" aria-hidden="true"></div>'+banner('<span class="eyebrow">A COURT</span><h2 style="margin:10px 0">'+(spaces[s.placeIndex||0])+'</h2><span class="kicker">'+['서울 송파구 잠실동','서울 성동구 성수동','서울 성동구 성수동','서울 성동구 성수동','서울 광진구 자양동'][s.placeIndex||0]+'</span>')+strip('users','경기 인원','','','5 vs 5')+strip('sun','구장 유형','','','실외 · 인조잔디')+strip('car','주차 안내','','','구장에 문의')+act('이 구장으로 선택','choose:'+(s.placeIndex||0));break
case 'resume':h='기록이 중단됐어요';body=desc('마지막으로 저장된 점수와 시간부터 이어갈 수 있어요.')+banner('<span class="eyebrow">저장된 기록</span><div class="bigprice">A팀 2 : 1 B팀</div><span class="kicker">남은 시간 07:24</span>')+act('기록 이어가기','restoregame')+btn('end','이대로 경기 종료','sub short full');break
case 'paymethod':h='어떻게 송금할까요?';body='<div class="bigprice">'+won(share(2))+'</div><div class="call"><strong>'+esc(bank)+' · 김범준</strong><small>000-0000-0000 · 예시 계좌</small></div>'+btn('copybank',icon('copy')+'계좌번호 복사','action fix')+hint('은행 앱에서 직접 송금한 후 아래 버튼을 눌러 주세요. 이 버튼으로 송금되지는 않아요.')+act('송금했어요','tell');break
case 'bankdialog':h='은행 선택';body='<input data-f="bankQ" aria-label="은행 이름" placeholder="은행 이름으로 검색" value="'+esc(s.bankQ||'')+'">'+title('은행 목록')+'<div class="banklist compactlist">'+bankList(s.bankQ||'')+'</div>';break
case 'postdialog':h='공지 작성';body=field('제목','subject',s.subject??'토요일 경기 준비물')+'<label><span class="field">내용</span><textarea data-f="content" rows="4" placeholder="팀원에게 전할 내용을 입력하세요">'+esc(s.content??'흰색 상의를 입고 10분 전까지 모여 주세요.')+'</textarea></label>'+rowBtn('상단에 고정','공지 목록 맨 위에 표시해요.','pin',s.pin??true)+act('공지 등록','publish');break
case 'survey':h='팀 투표 만들기';body=field('질문','question',s.question??'다음 주 몇 시가 좋으세요?')+field('선택지 1','a1',s.a1??'토요일 오후 8시')+field('선택지 2','a2',s.a2??'일요일 오전 9시')+(s.third?field('선택지 3','a3',s.a3??'') :btn('another',icon('plus')+'선택지 추가','sub short full'))+rowBtn('복수 선택','여러 답을 고를 수 있어요.','multi',s.multi)+act('투표 만들기','addsurvey');break
case 'teamvote':h=survey.name;body=survey.options.map((t,i)=>btn('pickvote:'+i,icon(picks.includes(i)?'circle-check':'circle')+esc(t),'action fix inset '+(picks.includes(i)?'main':''))).join('')+act('투표 완료','p:posts');h=esc(h);break
case 'openpost':h=esc(messages[j].name);body='<div class="post">'+esc(messages[j].body)+'</div>'+act('닫기');break
case 'bye':h='정말 탈퇴하시겠어요?';body=desc('탈퇴 전에 팀장 권한과 남은 정산을 확인해 주세요.')+strip('shield','팀장 권한 넘기기','킥데이 FC','p:roster')+strip('wallet','진행 중인 정산 확인','12월 구장비','p:pay')+act('계속 이용하기','p:settingspage')+btn('stay','회원 탈퇴','red full short');break
case 'noalerts':h='알림';body=fallback('bell-off','새로운 알림이 없어요','경기와 팀 소식이 생기면 이곳에 알려드려요.','p:settingspage','알림 설정');break
case 'failalerts':h='알림';body=fallback('cloud-off','알림을 불러오지 못했어요','인터넷 연결을 확인하고 다시 시도해 주세요.','p:news','다시 시도');break
case 'manageuser':h=people[j]||approvedPeople[j-10];body=j===9?'팀장 · 나':act(assist.has(j)?'총무 해제':'총무 지정','role:'+j)+btn('deny:'+j,'팀에서 내보내기','red full short');break
case 'deny':h='팀에서 내보낼까요?';body=(people[j]||approvedPeople[j-10])+' 님을 팀 목록에서 제외해요.'+act('내보내기','removeuser:'+j);break
case 'alerts':h='팀 소식';body=notices();break
case 'notice':h='팀 공지';body='<h2>토요일은 흰색 상의 챙겨 주세요</h2><p style="margin-top:10px">12월 26일 자체전은 흰색 상의를 입고 진행해요. 경기 시작 10분 전까지 모여 주세요.</p>'+act('경기 보기','game:0');break
case 'teams':h='내 팀';body=btn('p:team','<span class="crest">KD</span><strong class="grow">킥데이 FC</strong>'+icon('check'),'line')+act('내 정보','p:profile');break
case 'game':h=dlabel(g.date)+' '+g.time;body='<div class="row"><span class="chip yes">'+g.type+'</span>'+esc(g.loc)+'</div><div class="divider"></div>'+vote(j)+(g.deadline?'<div class="sub" style="margin-top:10px">투표 마감 · '+g.deadline+'</div>':'')+(j===0&&s.page!=='match'?act('경기 상세 보기','p:detail'):'');break
case 'confirm':h='입금을 확인했나요?';body=(people[j]||approvedPeople[j-10])+' · '+esc(billName)+' '+won(share(j))+act('납부 완료로 변경','approve:'+j);break
case 'remind':h='미납자에게 알림을 보낼까요?';body=people.filter((_,i)=>paid[i]===0).join(', ')+act(count(0)+'명에게 알림 보내기','sent');break
case 'account':h='정산 계좌';body='<h3>'+esc(bank)+' · 김범준</h3><p style="margin-top:10px">000-0000-0000 · 예시 계좌</p>'+act('닫기');break
case 'bill':h='정산 내역';body='<div class="line"><strong class="grow">'+esc(billName)+' · 10명</strong>'+money(10)+'</div><div class="line"><strong class="grow">11월 구장비 · 완료</strong>140,000원</div>';break
case 'invite':h='팀원 초대';body='<small>팀 가입 시 아래 코드를 입력해 주세요.</small><h1 style="margin-top:12px;user-select:all">SAMPLE-01</h1>'+act('초대 코드 복사','copy');break
case 'member':h=people[j]||approvedPeople[j-10];body=esc(teamTitle)+' · '+(j===9?'팀장':assist.has(j)?'총무':'멤버')+act('닫기');break
case 'settings':h='팀 관리';body='<small>팀 이름</small><h3>킥데이 FC</h3><div class="divider"></div><small>활동 지역</small><h3>서울 성동구</h3>'+act('멤버 관리','p:team');break
case 'end':h='경기를 종료할까요?';body='A팀 '+score[0]+' : '+score[1]+' B팀'+act('결과 확정','finish');break
case 'notify':case 'location':h=a==='notify'?'알림 설정':'위치 권한';body='<label class="between">'+(a==='notify'?'경기 및 정산 알림':'가까운 풋살장 찾기')+'<input type="checkbox" data-f="'+a+'" '+(s[a]?'checked':'')+'></label>'+act('확인');break
case 'social':h='간편 로그인';body=['카카오','네이버','Google'].map(t=>act(t+'로 계속','p:home')).join('');break
case 'pw':case 'email':case 'signup':h=a==='pw'?'비밀번호 찾기':a==='email'?'이메일로 로그인':'이메일 회원가입';body='<small>체험용 계정으로 미리 볼 수 있어요.</small><div class="panel" style="margin-top:15px;background:#232c30">kickday@example.com</div>'+act(a==='pw'?'재설정 메일 받기':'체험 계정으로 시작',a==='pw'?'sent':'p:home');break
}
return '<div class="sheetbg"><div role="dialog" aria-label="'+h+'" class="sheet"><div class="between" style="margin-bottom:16px"><h2>'+h+'</h2>'+close+'</div>'+body+'</div></div>'
}
const wall=root.querySelector('.phones')
const palette=['포레스트 · 민트']
let tone=0,compare=false
const focus=['home','discover','openpeople']
const sets=[['홈과 경기',focus],['참석 투표',['memberhome','voted','poll']],['경기 당일',['ready','match','result']],['정산 흐름',['newpay','memberpay','pay']],['팀과 내 정보',['clubpanel','feesummary','player']],['시작하기',['splash','login','teamstart']]]
let mode=0
function reset(){
narrow=root.clientWidth<940
const list=section===-1?sets[mode][1]:pages.slice(section*3,section*3+3)
let names=compare?Array(narrow?1:3).fill(list[pos]):narrow||zoom?[list[pos]]:list
states=names.map(init)
wall.className='phones'+(zoom&&!compare?' zoomed':'')
wall.innerHTML=names.map(()=>'<div class="case"><div class="cap"></div><div class="kd"></div></div>').join('')
screens=Array.from(wall.querySelectorAll('.kd'))
show()
}
function show(){
const list=section===-1?sets[mode][1]:pages.slice(section*3,section*3+3)
picker.innerHTML='<div class="palette">'+sets.map(([t],j)=>btn('mode:'+j,t,section===-1&&mode===j?'on':'')).join('')+'</div><div class="jump"><select aria-label="90개 화면 선택" class="cursor-interaction"><option value="-1">전체 90개 화면</option>'+sections.map((t,k)=>'<option value="'+k+'" '+(section===k?'selected':'')+'>'+pad(k*3+1)+'–'+pad(k*3+3)+'  '+t+'</option>').join('')+'</select>'+btn('resetdemo',icon('rotate-ccw')+'초기화','','시안 초기화')+'</div>'+((zoom||narrow)?'<div class="smallpick">'+list.map((p,j)=>btn('item:'+j,pad(pages.indexOf(p)+1)+' '+labels[p],j===pos?'on':'')).join('')+'</div>':'')
screens.forEach((el,i)=>{
const s=states[i],p=s.page,n=pages.indexOf(p),base=overlays[p]?.[0]||p
let tab={ready:'match',result:'match',livemember:'match',autoresult:'match',nomatch:'match',offline:'home',nopay:'pay',memberpay:'pay',empty:'home',homeload:'home',homeerr:'home',memberhome:'home',voted:'home',calempty:'calendar',calerror:'calendar',memberteam:'team'}[base]||base
tab=({match:'clubpanel',team:'clubpanel',memberteam:'clubpanel',calendar:'discover',pay:'feesummary',feearchive:'feesummary',mygames:'discover',savedgames:'discover',noresults:'discover'})[tab]||tab
const color=compare?i:tone
el.dataset.color=color
el.previousElementSibling.innerHTML='<div><span>'+(n>=0?pad(n+1):'＋')+'</span>'+(labels[p]||'추가 화면')+'</div>'+(compare?'<strong>'+palette[color]+'</strong>':zoom?btn('restore',icon('minimize-2')+'목록'):!narrow?btn('zoom:'+n,icon('maximize-2')+'크게 보기'):'')
let body=toPage[base](s);if(p==='stuck')body=body.replace(tick(sec),'07:24')
if(s.member||['memberhome','memberteam','memberpay','livemember','voted'].includes(p)){
body=body.replace(/<button[^>]*data-a="p:(?:create|compose|menu|pollform|manage|newpay)"[^>]*>.*?<[/]button>/g,'').replaceAll('data-a="p:ready"','data-a="p:livemember"').replaceAll('data-a="p:roster"','data-a="p:memberteam"')
}
el.innerHTML='<div class="page '+(p==='login'?'login':p.startsWith('intro')||p==='splash'||p==='socialin'?'intro':'')+'">'+body+'</div>'+(['home','discover','clubpanel','feesummary','player'].includes(tab)?nav(tab):'')+sheet(s)

})
document.querySelectorAll('i[data-lucide]').forEach(i=>{const a=document.createElementNS('http://www.w3.org/2000/svg','svg');a.setAttribute('viewBox','0 0 24 24');a.setAttribute('fill','none');a.setAttribute('stroke','currentColor');a.setAttribute('stroke-linecap','round');a.setAttribute('stroke-linejoin','round');a.innerHTML=icons[i.getAttribute('data-lucide')]||'';i.replaceWith(a)})
}
picker.addEventListener('change',e=>{if(e.target.tagName==='SELECT'){section=Number(e.target.value);pos=0;zoom=false;reset()}})
function toast(i,t){
const el=document.createElement('div');el.className='toast';el.setAttribute('role','status');el.textContent=t;screens[i].querySelector('.toast')?.remove();screens[i].append(el);setTimeout(()=>el.remove(),2300)
}
root.addEventListener('input',e=>{
let el=e.target,f=el.dataset.f;if(!f)return
let panel=el.closest('.kd'),s=states[screens.indexOf(panel)];s[f]=el.type==='checkbox'?el.checked:el.value
if(f==='bankQ'||f==='areaQ'){
panel.querySelector(f==='bankQ'?'.banklist':'.arealist').innerHTML=f==='bankQ'?bankList(el.value):areaList(el.value)
document.querySelectorAll('i[data-lucide]').forEach(i=>{const a=document.createElementNS('http://www.w3.org/2000/svg','svg');a.setAttribute('viewBox','0 0 24 24');a.setAttribute('fill','none');a.setAttribute('stroke','currentColor');a.setAttribute('stroke-linecap','round');a.setAttribute('stroke-linejoin','round');a.innerHTML=icons[i.getAttribute('data-lucide')]||'';i.replaceWith(a)})
}
if(f==='memberQ'&&panel.querySelector('.scene'))panel.querySelector('.scene').remove()
if(f==='search'){panel.querySelector('.memberlist').innerHTML=members(s.search);document.querySelectorAll('i[data-lucide]').forEach(i=>{const a=document.createElementNS('http://www.w3.org/2000/svg','svg');a.setAttribute('viewBox','0 0 24 24');a.setAttribute('fill','none');a.setAttribute('stroke','currentColor');a.setAttribute('stroke-linecap','round');a.setAttribute('stroke-linejoin','round');a.innerHTML=icons[i.getAttribute('data-lucide')]||'';i.replaceWith(a)})}
if(f==='totalfee'){panel.querySelector('.fee').textContent=estimate(Number(el.value));panel.querySelector('.splitInfo').textContent=formula(Number(el.value))}
if(f==='memberQ'||f==='place'){
panel.querySelector(f==='place'?'.groundlist':'.rosterlist').innerHTML=f==='place'?grounds(el.value):rosterList(el.value)
document.querySelectorAll('i[data-lucide]').forEach(i=>{const a=document.createElementNS('http://www.w3.org/2000/svg','svg');a.setAttribute('viewBox','0 0 24 24');a.setAttribute('fill','none');a.setAttribute('stroke','currentColor');a.setAttribute('stroke-linecap','round');a.setAttribute('stroke-linejoin','round');a.innerHTML=icons[i.getAttribute('data-lucide')]||'';i.replaceWith(a)})
}
if(f in prefs){prefs[f]=el.checked;root.querySelectorAll('input[data-f="'+f+'"]').forEach(t=>t.checked=el.checked)}
if(f==='later')show()
})
root.addEventListener('click',e=>{
let target=e.target.closest('[data-a]'),i=screens.indexOf(e.target.closest('.kd'))
if(e.target.classList.contains('sheetbg')){const st=states[i];if(overlays[st.page])states[i]=init(overlays[st.page][0]);else st.modal='';show();return}
if(!target)return
let code=target.dataset.a,[a,b,c]=code.split(':'),j=Number(b),s=states[i],note=''
if(a==='mode'){mode=j;section=-1;pos=0;zoom=false;reset();return}
if(a==='resetdemo'){clearPublic();approvedCount=0;playedTime=null;mvp=-1;clockEnd=0;hasPlayed=false;sec=444;history=[0,1,0];score=[2,1];running=false;done=false;finalScore=[3,2];order=people.slice();chosenFee=150000;fee=15000;billName='12월 구장비';paid=[1,1,0,0,0,2,2,2,2,2];bank='킥데이은행';reported=false;seen=false;teamTitle='킥데이 FC';region='서울 성동구';joinRequired=true;messages=[];picks=[];prefs={noti:true,paynoti:true,geo:false};assist=new Set([0]);removed.clear();games.splice(0,games.length,...JSON.parse(defaultGames));section=-1;mode=0;pos=0;zoom=false;reset();return}
if(a==='turn'){section=((section+1+j+31)%31)-1;zoom=false;pos=0;reset();return}
if(a==='tone'){tone=j;if(compare){compare=false;reset()}else show();return}
if(a==='compare'){compare=!compare;zoom=false;reset();return}
if(a==='item'){pos=j;reset();return}
if(a==='zoom'){if(j<0){reset();return}const prev=states.find(x=>x.page===pages[j]);if(section===-1&&sets[mode][1].includes(pages[j]))pos=sets[mode][1].indexOf(pages[j]);else{section=Math.floor(j/3);pos=j%3}zoom=true;reset();if(prev){states[0]=prev;show()}return}
if(a==='restore'){zoom=false;reset();return}
const go=p=>{states[i]=init(p)}
switch(a){
case 'listtab':s.ft=j;break
case 'pubtab':s.subTab=j;break
case 'pubopen':go('openpeople');states[i].listId=j;break
case 'likegame':if(likes.has(j))likes.delete(j);else likes.add(j);break
case 'pickopt':s[b]=c;break
case 'applyfilter':s.areaFilter=s.ra||s.areaFilter;s.dayFilter=s.rd||s.dayFilter;s.sizeFilter=s.rs||s.sizeFilter;s.modal='';if(s.page==='findfilters'||s.page==='noresults')s.page='discover';break
case 'applyquery':s.query=s.qterm?.trim()||'';s.modal='';break
case 'cleanquery':s.query='';s.qterm='';break
case 'resetlist':go('discover');states[i].ft=0;break
case 'confirmgame':if(c==='withdraw')joined.delete(j);else if(joined.has(j)||hasRoom(listings[j],j))joined.add(j);else return toast(i,'이미 정원이 찼어요.');go('openpeople');states[i].listId=j;note=c==='withdraw'?'참석을 취소했어요.':'내 참여 경기에 추가했어요.';break
case 'chatpost':if(!joined.has(j)||!s.chatText?.trim())return toast(i,'메시지를 입력해 주세요.');(chatLog[j]||(chatLog[j]=[])).push(s.chatText.trim());s.chatText='';break
case 'costtab':go(j?'feearchive':'feesummary');break
case 'billstart':go('newpay');states[i].totalfee=100000;break
case 'advert':if(s.adTitle?.trim()===''||s.areaName?.trim()==='')return toast(i,'지역과 제목을 입력해 주세요.');adSaved=true;go('clubpanel');note='모집 중으로 변경했어요.';break
case 'accept':case 'decline':if(requests[j]){if(a==='accept'){approvedCount++;approvedPeople.push(requests[j])}requests.splice(j,1);note=a==='accept'?'신청을 승인했어요.':'신청을 거절했어요.'}break
case 'pubsave':{
let date=s.pubDate??'2027-01-08',time=s.pubTime??'20:00',cost=Number(s.cost??10000),place=(s.placeName??'잠실 풋살파크 A구장').trim(),name=(s.gameTitle??'금요일 저녁 풋살').trim()
if(!name||!place||!date||date<now||!time||!Number.isFinite(Date.parse(date+'T'+time))||!Number.isSafeInteger(cost)||cost<0||cost>9999999)return toast(i,'경기명과 장소, 날짜, 참가비를 확인해 주세요.')
listings.push([dlabel(date),time,place,s.zone||'서울',name,0,s.kind==='6v6'?12:10,cost]);joined.add(listings.length-1);go('mygames');note='내 참여 목록에 등록했어요.';break}
case 'ondate':go('create');states[i].date='2026-12-24';states[i].deadline=2;states[i].custom='2026-12-24T18:00';break
case 'edit':if(!s.date||!s.time||(!s.later&&!s.loc.trim()))return toast(i,'날짜와 시간, 장소를 확인해 주세요.');Object.assign(games[0],{date:s.date,time:s.time,loc:s.later?'장소 미정':s.loc,type:s.type?'대외전':'자체전'});go('detail');note='예시 경기를 수정했어요.';break
case 'book':s.book=j;break
case 'recordbook':go('detail');note='예시 예약 기록을 저장했어요.';break
case 'openclub':teamTitle=s.club?.trim()||'킥데이 FC';region=s.area?.trim()||'서울 성동구';go('empty');break
case 'joincode':if((s.joincode??'SAMPLE-01')!=='SAMPLE-01')return toast(i,'예시 코드 SAMPLE-01을 사용해 주세요.');go('memberhome');break
case 'scorefix':go('match');done=false;score=finalScore.slice();history=Array(score[0]).fill(0).concat(Array(score[1]).fill(1));sec=0;break
case 'restoregame':clockEnd=Date.now()+444000;history=[0,1,0];score=[2,1];sec=444;done=false;running=true;go('match');break
case 'copybank':note='예시 계좌라 실제로 복사하지 않아요.';break
case 'tell':reported=true;paid[2]=1;go('memberpay');note='입금 확인 대기로 변경했어요.';break
case 'usebank':bank=banks[j];go('bankform');break
case 'stay':go('settingspage');note='미리보기에서는 계정이 삭제되지 않아요.';break
case 'clearquery':go('roster');break
case 'another':s.third=true;break
case 'publish':{
const name=s.subject??'토요일 경기 준비물',body=s.content??'흰색 상의를 입고 10분 전까지 모여 주세요.'
if(!name.trim()||!body.trim())return toast(i,'제목과 내용을 입력해 주세요.')
messages.unshift({name,body,pin:s.pin??true});go('posts');note='예시 공지에 추가했어요.';break}
case 'addsurvey':survey={name:s.question||'다음 주 몇 시가 좋으세요?',options:[s.a1||'토요일 오후 8시',s.a2||'일요일 오전 9시',s.a3].filter(Boolean),multi:s.multi};picks=[];go('posts');states[i].modal='teamvote';break
case 'pickvote':picks=survey.multi?(picks.includes(j)?picks.filter(v=>v!==j):[...picks,j]):[j];break
case 'area':go('manage');states[i].region=areas[j];break
case 'checkvenue':{let form=s.form;go('venuedetail');states[i].placeIndex=j;states[i].form=form;break}
case 'p':{const member=s.member||['memberhome','memberpay','memberteam','livemember','voted'].includes(s.page);go(member?({clubpanel:'memberteam',feesummary:'memberpay',home:'memberhome',team:'memberteam',match:'livemember',pay:'memberpay'}[b]||b):b==='match'?(done?'result':hasPlayed?'match':'ready'):b);states[i].member=member}if(b==='create'&&s.day>=now)states[i].date=s.day;if(['poll','detail'].includes(b))states[i].game=s.game;if(b==='venue'&&s.page==='create')states[i].form=s;break
case 'category':s.category=j;break
case 'choose':case 'undecided':states[i]=s.form||init('create');states[i].later=a==='undecided';states[i].loc=spaces[j]||'';break
case 'read':seen=true;note='모든 알림을 읽었어요.';break
case 'readpost':s.readPost=true;break
case 'kick':hasPlayed=true;playedTime=null;mvp=-1;clockEnd=Date.now()+720000;history=[];score=[0,0];sec=720;done=false;running=true;go('match');break
case 'undo':if(history.length)score[history.pop()]--;else note='취소할 득점이 없어요.';break
case 'makebill':{
let v=Number(s.totalfee??150000)
if(!Number.isSafeInteger(v)||v<10||v>99999999||!(s.paytitle??'12월 구장비').trim())return toast(i,'이름과 금액을 확인하세요. 10원 이상을 원 단위로 입력해 주세요.')
chosenFee=v;fee=Math.floor(v/10);reported=false;billName=s.paytitle??'12월 구장비';paid=people.map(()=>0);go('pay');states[i].filter=0;note='시안에 새 정산을 만들었어요.';break}
case 'role':if(assist.has(j))assist.delete(j);else assist.add(j);s.modal='';break
case 'removeuser':removed.add(j);s.modal='';note='시안 속 멤버를 목록에서 제외했어요.';break
case 'saveteam':joinRequired=s.join??joinRequired;teamTitle=s.teamTitle?.trim()||teamTitle;region=s.region?.trim()||region;go('team');break
case 'joinapp':if(!s.termsAgree||!s.privacyAgree||!s.username?.trim())return toast(i,'이름과 필수 동의 항목을 확인해 주세요.');go('permissions');break
case 'reconnect':case 'retry':go('home');note='예시 일정을 불러왔어요.';break
case 'request':note=s.code?'가입 신청 화면을 체험했어요.':'초대 코드를 입력해 주세요.';break
case 'leave':case 'terms':case 'privacy':case 'otherteam':case 'newteam':note='디자인 미리보기에서는 이용할 수 없어요.';break
case 'close':if(overlays[s.page]&&s.modal===overlays[s.page][1])go(overlays[s.page][0]);else s.modal='';break
case 'alerts':seen=true;s.modal=a;break
case 'filter':s.filter=[1,0,2][j];break
case 'date':s.day=s.day===b?'':b;break
case 'all':s.day='';break
case 'today':s.year=2026;s.month=11;s.day=now;break
case 'next':case 'prev':{let d=new Date(s.year,s.month+(a==='next'?1:-1),1);s.month=d.getMonth();s.year=d.getFullYear();s.day='';break}
case 'vote':{let g=games[j],k=Number(c);if(s.page==='voted'){g.mine=0;s.page='memberhome'}if(k===0&&g.yes>=g.total){toast(i,'정원이 찼어요.');return}g.mine=g.mine===k?-1:k;s.modal='';note=g.mine<0?'투표를 취소했어요.':options[k]+(k===1?'로':'으로')+' 표시했어요.';break}
case 'type':case 'deadline':s[a]=j;break
case 'recent':s.loc=games[0].loc;break
case 'save':{
if(!s.date||s.date<now||!s.time)return toast(i,'경기 날짜와 시간을 확인해 주세요.')
if(!s.later&&!s.loc.trim())return toast(i,'장소를 입력하거나 장소 미정을 선택해 주세요.')
const start=Date.parse(s.date+'T'+s.time+'Z'),deadline=s.deadline===2?(s.custom?Date.parse(s.custom+'Z'):NaN):start-(2-s.deadline)*86400000
if(!Number.isFinite(deadline)||deadline>=start||deadline<Date.parse(now+'T10:25Z'))return toast(i,'지금부터 경기 시작 전까지 마감 시간을 설정해 주세요.')
for(let r=0;r<(s.repeat?12:1);r++){
let date=new Date(start+r*604800000).toISOString().slice(0,10),end=new Date(deadline+r*604800000).toISOString()
games.push({date,time:s.time,type:s.type?'대외전':'자체전',yes:0,total:s.type?12:10,mine:-1,loc:s.later?'장소 미정':s.loc.trim(),deadline:dlabel(end.slice(0,10))+' '+end.slice(11,16)})
}
states[i]={...init('calendar'),year:Number(s.date.slice(0,4)),month:Number(s.date.slice(5,7))-1,day:s.date};note='예시 일정에 '+(s.repeat?12:1)+'경기를 추가했어요.';break}
case 'approve':paid[j]=2;s.modal='';note='납부 완료로 변경했어요.';break
case 'sent':s.modal='';note='시안에서는 실제로 발송되지 않아요.';break
case 'copy':if(navigator.clipboard)navigator.clipboard.writeText('SAMPLE-01').then(()=>toast(i,'초대 코드를 복사했어요.')).catch(()=>toast(i,'코드를 길게 눌러 복사해 주세요.'));else note='코드를 길게 눌러 복사해 주세요.';break
case 'more':case 'fewer':s.allMembers=a==='more';s.search='';break
case 'toggle':if(!running)clockEnd=Date.now()+sec*1000;if(!sec)return toast(i,'경기 시간이 끝났어요.');running=!running;break
case 'goal':if(!done){score[j]++;history.push(j)}else note='경기가 종료됐어요.';break
case 'finish':playedTime=720-sec;hasPlayed=true;running=false;done=true;finalScore=score.slice();go('result');break
case 'newgame':history=[];done=false;score=[0,0];sec=720;go('ready');break
case 'award':mvp=j;s.modal='';note=order[j]+' 님을 MVP로 선정했어요.';break
case 'swap':if(s.pick===undefined){s.pick=j}else{let z=s.pick;[order[z],order[j]]=[order[j],order[z]];s.pick=undefined}break
case 'shuffle':s.pick=undefined;for(let n=order.length-1;n>0;n--){let z=Math.floor(Math.random()*(n+1));[order[z],order[n]]=[order[n],order[z]]}break
default:s.modal=code
}
show();if(note)toast(i,note)
})
setInterval(()=>{if(running&&sec>0){sec=Math.max(0,Math.ceil((clockEnd-Date.now())/1000));root.querySelectorAll('.clock').forEach(el=>el.textContent=tick(sec));if(!sec){playedTime=720;hasPlayed=true;running=false;done=true;finalScore=score.slice();states.forEach(s=>{if(s.page==='match'){s.page='autoresult';s.modal=''}});show()}}},1000)
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if((root.clientWidth<940)!==narrow){compare=false;reset()}}).observe(root)
reset()
})()
