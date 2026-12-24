// Design review only. Omit this file and boards.ts from release imports.
import {createElement as h, useState} from 'react'
import {ScrollView, View, Text, Image, Pressable, TextInput} from 'react-native'
import {color as c, type as t} from './tokens'
import {boards} from './boards'
export function ScreenGallery(){
  const [page,setPage]=useState<number|null>(null)
  const [query,setQuery]=useState('')
  const screen=page===null?null:boards[page]
  const link=(label:string,go:()=>void)=>h(Pressable,{onPress:go,accessibilityRole:'button',style:{minHeight:46,justifyContent:'center',paddingHorizontal:10}},
    h(Text,{style:{...t.body,color:c.accent}},label))
  return h(View,{style:{flex:1,padding:14,backgroundColor:c.bg}},
    screen&&page!==null?h(View,{style:{flex:1}},
      h(View,{style:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}},
        link('이전',()=>setPage((page+boards.length-1)%boards.length)),link('전체 목록',()=>setPage(null)),
        link('다음',()=>setPage((page+1)%boards.length))),
      h(Text,{style:{...t.section,color:c.text}},screen.name),
      h(Text,{style:{...t.label,color:c.secondary,marginVertical:8}},screen.note),
      h(ScrollView,{key:screen.id},h(Image,{accessibilityLabel:screen.name,source:screen.source,
        resizeMode:'contain',style:{width:'100%',aspectRatio:screen.ratio}}))):
    h(View,{style:{flex:1}},
      h(Text,{style:{...t.title,color:c.text}},'Kickday  /  90'),
      h(TextInput,{value:query,onChangeText:setQuery,placeholder:'화면명, 번호 또는 ID',placeholderTextColor:c.secondary,
        accessibilityLabel:'화면 검색',style:{minHeight:48,padding:12,marginVertical:12,backgroundColor:c.card,borderRadius:13,color:c.text}}),
      h(ScrollView,{keyboardShouldPersistTaps:'handled'},
        ...boards.map((b,i)=>(b.name+' '+b.id+' '+b.group).toLowerCase().includes(query.trim().toLowerCase())?
          h(Pressable,{key:b.id,accessibilityRole:'button',onPress:()=>setPage(i),style:{paddingVertical:14,borderBottomWidth:1,borderColor:c.border}},
            h(Text,{style:{...t.body,color:c.text}},b.name),h(Text,{style:{...t.label,color:c.secondary}},b.group+'  /  '+b.id)):null))))
}
