export type ProductionStatus='DRAFT'|'TRANSLATING'|'TRANSLATED'|'VOICING'|'AUDIO_READY'|'PUBLISHED'|'FAILED';
export type TranslationProvider='groq'|'gemini';
export type TranslationProviderStatus=Record<TranslationProvider,boolean>;
export type SpeechProvider='azure'|'google';
export type SpeechProviderStatus=Record<SpeechProvider,boolean>;

export const speechProviderLabels={azure:'Azure Speech',google:'Google Cloud TTS'} as const;
export const productionVoices=[
 {id:'azure:vi-VN-HoaiMyNeural',provider:'azure',name:'vi-VN-HoaiMyNeural',label:'Hoài Mỹ · Nữ'},
 {id:'azure:vi-VN-NamMinhNeural',provider:'azure',name:'vi-VN-NamMinhNeural',label:'Nam Minh · Nam'},
 {id:'google:vi-VN-Wavenet-A',provider:'google',name:'vi-VN-Wavenet-A',label:'WaveNet A · Nữ'},
 {id:'google:vi-VN-Wavenet-B',provider:'google',name:'vi-VN-Wavenet-B',label:'WaveNet B · Nam'},
 {id:'google:vi-VN-Wavenet-C',provider:'google',name:'vi-VN-Wavenet-C',label:'WaveNet C · Nữ'},
 {id:'google:vi-VN-Wavenet-D',provider:'google',name:'vi-VN-Wavenet-D',label:'WaveNet D · Nam'},
] as const;

export type ProductionProject={
 id:string;novelId:string;novelTitle:string;chapterId:string;chapterNumber:number;title:string;sourceLanguage:string;
 sourceText:string;translatedText:string;voice:string;voiceInstructions:string;status:ProductionStatus;
 audioReady:boolean;durationSeconds:number;translatedChunks:number;totalChunks:number;voicedParts:number;totalParts:number;
 lastError:string;createdAt:string;updatedAt:string;
};

export type ProductionSummary=Omit<ProductionProject,'sourceText'|'translatedText'|'voiceInstructions'>;
export type ProductionResponse={configured:boolean;voiceProviders:SpeechProviderStatus;project:ProductionProject;message?:string;done?:boolean};
