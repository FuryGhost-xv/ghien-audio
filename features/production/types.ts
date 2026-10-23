export type ProductionStatus='DRAFT'|'TRANSLATING'|'TRANSLATED'|'VOICING'|'AUDIO_READY'|'PUBLISHED'|'FAILED';

export type ProductionProject={
 id:string;novelId:string;novelTitle:string;chapterId:string;chapterNumber:number;title:string;sourceLanguage:string;
 sourceText:string;translatedText:string;voice:string;voiceInstructions:string;status:ProductionStatus;
 audioReady:boolean;durationSeconds:number;translatedChunks:number;totalChunks:number;voicedParts:number;totalParts:number;
 lastError:string;createdAt:string;updatedAt:string;
};

export type ProductionSummary=Omit<ProductionProject,'sourceText'|'translatedText'|'voiceInstructions'>;
export type ProductionResponse={configured:boolean;project:ProductionProject;message?:string;done?:boolean};

export const productionVoices=[
 {id:'marin',label:'Marin'},{id:'cedar',label:'Cedar'},{id:'coral',label:'Coral'},{id:'nova',label:'Nova'},
 {id:'sage',label:'Sage'},{id:'shimmer',label:'Shimmer'},{id:'onyx',label:'Onyx'},{id:'alloy',label:'Alloy'},
] as const;
