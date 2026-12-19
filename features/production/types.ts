export type ProductionStatus='DRAFT'|'TRANSLATING'|'TRANSLATED'|'VOICING'|'AUDIO_READY'|'PUBLISHED'|'FAILED';
export type TranslationProvider='groq'|'gemini';
export type TranslationProviderStatus=Record<TranslationProvider,boolean>;
export const productionSourceLanguages=['Tiếng Trung','Tiếng Anh','Tiếng Nhật','Tiếng Hàn','Khác'] as const;
export type SpeechProvider='azure'|'google'|'gemini'|'speechify';
export type SpeechProviderStatus=Record<SpeechProvider,boolean>;

export const speechProviderLabels={azure:'Azure Speech',google:'Google WaveNet',gemini:'Gemini TTS',speechify:'SpeechifyAI'} as const;
export const defaultProductionVoice={
 id:'gemini:Charon',provider:'gemini',name:'Charon',label:'Charon · Nam',
} as const;
export const productionVoices=[
 {id:'azure:vi-VN-HoaiMyNeural',provider:'azure',name:'vi-VN-HoaiMyNeural',label:'Hoài Mỹ · Nữ'},
 {id:'azure:vi-VN-NamMinhNeural',provider:'azure',name:'vi-VN-NamMinhNeural',label:'Nam Minh · Nam'},
 {id:'google:vi-VN-Wavenet-A',provider:'google',name:'vi-VN-Wavenet-A',label:'WaveNet A · Nữ'},
 {id:'google:vi-VN-Wavenet-B',provider:'google',name:'vi-VN-Wavenet-B',label:'WaveNet B · Nam'},
 {id:'google:vi-VN-Wavenet-C',provider:'google',name:'vi-VN-Wavenet-C',label:'WaveNet C · Nữ'},
 {id:'google:vi-VN-Wavenet-D',provider:'google',name:'vi-VN-Wavenet-D',label:'WaveNet D · Nam'},
 defaultProductionVoice,
 {id:'gemini:Puck',provider:'gemini',name:'Puck',label:'Puck · Nam'},
 {id:'gemini:Kore',provider:'gemini',name:'Kore',label:'Kore · Nữ'},
 {id:'gemini:Aoede',provider:'gemini',name:'Aoede',label:'Aoede · Nữ'},
 {id:'speechify:thanh-diep',provider:'speechify',name:'thanh-diep',label:'Thanh Diệp · Nữ'},
 {id:'speechify:lam',provider:'speechify',name:'lam',label:'Khánh · Nam'},
 {id:'speechify:ngon',provider:'speechify',name:'ngon',label:'Dung · Nam'},
 {id:'speechify:an-nhien',provider:'speechify',name:'an-nhien',label:'An Nhiên · Nữ'},
] as const;

export type ProductionProject={
 id:string;novelId:string;novelTitle:string;chapterId:string;chapterNumber:number;title:string;sourceLanguage:string;
 sourceText:string;translatedText:string;voice:string;voiceInstructions:string;status:ProductionStatus;
 audioReady:boolean;durationSeconds:number;translatedChunks:number;totalChunks:number;voicedParts:number;totalParts:number;
 lastError:string;createdAt:string;updatedAt:string;
};

export type ProductionSummary=Omit<ProductionProject,'sourceText'|'translatedText'|'voiceInstructions'>;
export type ProductionWorkspaceResponse={
 viewerId:string;
 voiceProviders:SpeechProviderStatus;
 translationProviders:TranslationProviderStatus;
 legacyProjects:ProductionSummary[];
};
