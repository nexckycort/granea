import {useBugReport,useFeatureRequest,type FeedbackState,type SubmissionResult} from '@nexckycort/nexo/react';
import {router,useLocalSearchParams} from 'expo-router';
import {useState} from 'react';
import {KeyboardAvoidingView,ScrollView,TextInput,View} from 'react-native';
import {Check} from 'lucide-react-native';
import {Button,Header,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {emailLooksValid,feedbackPayload} from './feedback-form';

type Submission={send:(payload:{message:string;email?:string})=>Promise<SubmissionResult>;state:FeedbackState};

export function FeedbackScreen(){
 const {kind}=useLocalSearchParams<{kind?:string}>();
 return kind==='bug'?<BugReport/>:<FeatureRequest/>;
}

function FeatureRequest(){
 const t=useTranslation();
 return <Form submission={useFeatureRequest()} title={t('Pedir una función')}
  intro={t('Cuéntanos qué te gustaría hacer con Granea.')} placeholder={t('Me gustaría poder…')}/>;
}

function BugReport(){
 const t=useTranslation();
 return <Form submission={useBugReport()} title={t('Reportar un error')}
  intro={t('Cuéntanos qué estabas haciendo y qué pasó. Tus fotos no se envían.')} placeholder={t('Al exportar una foto…')}/>;
}

function Form({submission:{send,state},title,intro,placeholder}:{submission:Submission;title:string;intro:string;placeholder:string}){
 const t=useTranslation();
 const [message,setMessage]=useState('');
 const [email,setEmail]=useState('');
 const payload=feedbackPayload({message,email});
 const done=state==='sent'||state==='queued';
 return <View style={s.screen}>
  <Header title={title} back={()=>router.back()}/>
  {done?<View style={{flex:1,alignItems:'center',justifyContent:'center',gap:14,padding:30}}>
   <Check size={40} color={C.amber}/>
   <Txt size={20} weight="600">{t('Gracias')}</Txt>
   <Txt color={C.muted} style={{textAlign:'center'}}>{state==='sent'?t('Recibimos tu mensaje.'):t('Se enviará cuando tengas conexión.')}</Txt>
   <Button style={{alignSelf:'stretch',marginTop:10}} onPress={()=>router.back()}>{t('Cerrar')}</Button>
  </View>:<KeyboardAvoidingView style={{flex:1}} behavior="padding">
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:18,gap:17}}>
    <Txt color={C.muted}>{intro}</Txt>
    <TextInput cursorColor={C.amber} selectionColor={C.amber} accessibilityLabel={t('Mensaje')} placeholder={placeholder} placeholderTextColor={C.muted}
     value={message} onChangeText={setMessage} multiline maxLength={4000} textAlignVertical="top" style={[s.textInput,{height:undefined,minHeight:160,paddingTop:14}]}/>
    <TextInput cursorColor={C.amber} selectionColor={C.amber} accessibilityLabel={t('Correo (opcional)')} placeholder={t('Correo (opcional)')} placeholderTextColor={C.muted}
     value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={200} style={s.textInput}/>
    <Txt size={12} color={emailLooksValid(email)?C.muted:C.danger}>{emailLooksValid(email)?t('Solo lo usamos para responderte.'):t('Revisa el correo.')}</Txt>
    {state==='error'&&<Txt size={13} color={C.danger}>{t('No se pudo enviar. Inténtalo de nuevo.')}</Txt>}
    <Button disabled={!payload||state==='sending'} onPress={()=>{if(payload)void send(payload);}}>{state==='sending'?t('Enviando…'):t('Enviar')}</Button>
   </ScrollView>
  </KeyboardAvoidingView>}
 </View>;
}
