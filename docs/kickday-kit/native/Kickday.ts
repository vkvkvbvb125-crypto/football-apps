import type {ReactNode} from "react"
import {createElement as h, useState} from 'react'
import {View, Text, Image, Pressable, ScrollView, TextInput, StyleSheet, useWindowDimensions} from 'react-native'
import type {TextInputProps} from 'react-native'
import {color as c, type as t, layout as l, responses, tabs} from './tokens'
import type {Vote, KickTab} from './tokens'
import {voteToSave} from './rules'

const art={
  ball:require('./assets/ball.png'), venue:require('./assets/venue.png'),
  ground:require('./assets/ground.png')
}
const s = StyleSheet.create({
  card:{padding:16,borderRadius:l.cardRadius,overflow:'hidden',backgroundColor:c.forest,borderWidth:1,borderColor:'#245840'},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  label:{...t.body,color:c.text,fontWeight:'700'},
  small:{...t.label,color:c.secondary},
  button:{alignItems:'center',justifyContent:'center',minHeight:l.buttonHeight,borderRadius:l.controlRadius,padding:8},
  split:{flex:1,minHeight:46,alignItems:'center',justifyContent:'center',borderRadius:13,padding:6},
  field:{...t.body,backgroundColor:c.card,borderColor:c.border,borderWidth:1,color:c.text,minHeight:50,paddingHorizontal:14,borderRadius:14},
  tag:{...t.label,backgroundColor:c.accent,color:c.onAccent,fontWeight:'800',paddingVertical:4,paddingHorizontal:8,borderRadius:8,alignSelf:'flex-start'},
  line:{marginVertical:14,height:1,backgroundColor:'#FFFFFF21'}
})
type Action={title:string;onPress:()=>void;disabled?:boolean;secondary?:boolean}
export function ActionButton({title,onPress,disabled=false,secondary=false}:Action) {
  return h(Pressable,{onPress,disabled,accessibilityRole:'button',accessibilityState:{disabled},
    style:[s.button,{backgroundColor:disabled?c.disabled:secondary?c.raised:c.accent}]},
    h(Text,{style:[s.label,{color:disabled||secondary?c.text:c.onAccent,fontSize:16}]},title))
}
export function Field({label,problem,style,...props}:TextInputProps & {label:string;problem?:string}){
  return h(View,{style:{gap:7}},h(Text,{style:s.label},label),
    h(TextInput,{accessibilityLabel:label,placeholderTextColor:c.secondary,...props,style:[s.field,style,problem?{borderColor:c.danger}:null]}),
    problem?h(Text,{style:[s.small,{color:c.danger}],accessibilityRole:'alert'},problem):null)
}
export type NextMatch={
  day:string;date:string;time:string;kind:string;venue?:string
  others:number;capacity:number;vote:Vote;onVote:(v:Vote)=>void
  onOpen:()=>void;onVenue:()=>void;locked?:boolean
}
export function MatchCard(p:NextMatch){
  const {width,fontScale}=useWindowDimensions()
  const compact=width<355||fontScale>1.15
  const showVenue=p.vote==='참석' && !!p.venue && p.venue!=='장소 미정'
  const count=p.others+Number(p.vote==='참석')
  return h(View,{style:s.card},
    h(View,{style:s.row},
      h(Pressable,{style:{flex:1},onPress:p.onOpen,accessibilityRole:'button',accessibilityHint:'경기 상세 열기'},
        h(View,{style:[s.row,{flexWrap:'wrap',gap:5}]},h(Text,{style:s.tag},p.day),
          h(Text,{style:[s.small,{color:c.text}]},p.date),h(Text,{style:s.small},p.kind)),
        h(Text,{style:[t.time,{fontSize:compact?39:52,color:c.text,fontStyle:'italic'}],numberOfLines:1,adjustsFontSizeToFit:true},p.time),
        h(Text,{style:[s.small,{color:c.text}]},p.venue||'장소 미정')),
      showVenue?h(Pressable,{style:{width:'36%',alignItems:'center'},accessibilityRole:'button',onPress:p.onVenue},
        h(Image,{source:art.venue,resizeMode:'contain',style:{width:'100%',height:70}}),
        h(Text,{style:s.label},'구장 정보 ›')):
        h(Image,{source:art.ball,accessible:false,resizeMode:'contain',style:{width:'38%',height:110}})),
    h(View,{style:s.line}),
    h(Text,{style:[s.label,{marginBottom:12}],accessibilityLiveRegion:'polite'},'참석 ',
      h(Text,{style:{color:c.accent,fontSize:18}},String(count)),' / '+p.capacity+'명'+(p.locked?'   ·   투표 마감':'')),
    h(View,{style:s.row},...responses.map(v=>{
      const selected=p.vote===v
      const disabled=!!p.locked||(v==='참석'&&!selected&&count>=p.capacity)
      const primary=selected||(!p.vote&&v==='참석'&&!disabled)
      return h(Pressable,{key:v,accessibilityRole:'button',accessibilityState:{selected,disabled},disabled,
        style:[s.split,{backgroundColor:primary?c.accent:'#FFFFFF16'}],
        onPress:()=>p.onVote(voteToSave(p.vote,v,p.others,p.capacity))},
        h(Text,{style:[s.label,{color:primary?c.onAccent:disabled?c.secondary:c.text}]},(selected?'✓ ':'')+v))
    })))
}
export function MatchTile(p:{date:string;time:string;venue:string;status:string;players:string;onOpen:()=>void}){
  return h(Pressable,{onPress:p.onOpen,accessibilityRole:'button',style:s.card},
    h(Image,{source:art.ground,resizeMode:'cover',style:{position:'absolute',right:0,top:0,width:'52%',height:'140%',opacity:0.4}}),
    h(Text,{style:s.tag},p.status),h(Text,{style:[t.section,{color:c.text,marginTop:8}]},p.date+' '+p.time),
    h(Text,{style:s.label},p.venue),h(Text,{style:[s.small,{color:c.text,marginTop:7}]},p.players))
}
export function TabBar(p:{active:KickTab;onSelect:(key:KickTab)=>void;renderIcon?:(key:KickTab,color:string)=>ReactNode;bottom?:number}){
  return h(View,{style:[s.row,{backgroundColor:c.tab,paddingBottom:p.bottom??0,gap:0}]},...tabs.map(key=>{
    const selected=key===p.active
    const color=selected?c.accent:c.secondary
    return h(Pressable,{key,accessibilityRole:'tab',accessibilityState:{selected},onPress:()=>p.onSelect(key),
      style:[s.split,{gap:4,minHeight:60}]},p.renderIcon?.(key,color),h(Text,{style:[s.small,{color}]},key))
  }))
}
// Standalone local interaction example. Mount inside the app's safe area.
export function KickdayDemo(){
  const [vote,setVote]=useState<Vote>(null)
  const [note,setNote]=useState('')
  return h(ScrollView,{style:{backgroundColor:c.bg},contentContainerStyle:{padding:l.inset,gap:18}},
    h(Text,{style:[t.title,{color:c.text,fontStyle:'italic'}]},'Kickday'),
    h(Text,{style:[t.section,{color:c.text}]},'범준님, 오늘도 풋살 한 게임 어때요?'),
    h(MatchCard,{day:'D-2',date:'12월 26일 (토)',time:'20:00',kind:'자체전',venue:'잠실 풋살파크 A구장',
      others:9,capacity:10,vote,onVote:(v:Vote)=>{setVote(v);setNote(v||'투표 취소')},
      onOpen:()=>setNote('킥데이 FC · 5대5 자체전'),onVenue:()=>setNote('잠실 풋살파크 A구장 · 서울 송파구 잠실동')}),
    h(Text,{style:s.label,accessibilityLiveRegion:'polite'},note),
    h(ActionButton,{title:'처음으로',secondary:true,onPress:()=>{setVote(null);setNote('')}}))
}
