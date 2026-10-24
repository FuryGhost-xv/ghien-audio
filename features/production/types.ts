export type ProductionStatus='DRAFT'|'TRANSLATING'|'TRANSLATED'|'VOICING'|'AUDIO_READY'|'PUBLISHED'|'FAILED';
export type TranslationProvider='groq'|'gemini';
export type TranslationProviderStatus=Record<TranslationProvider,boolean>;

export type ProductionProject={
 id:string;novelId:string;novelTitle:string;chapterId:string;chapterNumber:number;title:string;sourceLanguage:string;
 sourceText:string;translatedText:string;voice:string;voiceInstructions:string;status:ProductionStatus;
 audioReady:boolean;durationSeconds:number;translatedChunks:number;totalChunks:number;voicedParts:number;totalParts:number;
 lastError:string;createdAt:string;updatedAt:string;
};

export type ProductionSummary=Omit<ProductionProject,'sourceText'|'translatedText'|'voiceInstructions'>;
export type ProductionResponse={configured:boolean;voiceConfigured:boolean;project:ProductionProject;message?:string;done?:boolean};

export const productionVoices=[
 {id:'cosyvoice',label:'Giọng CosyVoice tiếng Việt đã cấu hình'},
] as const;
