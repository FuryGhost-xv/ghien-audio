export type ProductionStatus='DRAFT'|'TRANSLATING'|'TRANSLATED'|'VOICING'|'AUDIO_READY'|'PUBLISHED'|'FAILED';
export type TranslationProvider='groq'|'gemini';
export type TranslationProviderStatus=Record<TranslationProvider,boolean>;
export const productionSourceLanguages=['Tiếng Trung','Tiếng Anh','Tiếng Nhật','Tiếng Hàn','Khác'] as const;
export const defaultProductionVoice = { id: 'speechify:thanh-diep', name: 'thanh-diep', label: 'Thanh Diệp · Nữ' } as const;
export const productionVoices = [
  defaultProductionVoice,
  { id: 'speechify:lam', name: 'lam', label: 'Khánh · Nam' },
  { id: 'speechify:ngon', name: 'ngon', label: 'Dung · Nam' },
  { id: 'speechify:an-nhien', name: 'an-nhien', label: 'An Nhiên · Nữ' },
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
 voiceProviders:{ speechify: boolean };
 translationProviders:TranslationProviderStatus;
 legacyProjects:ProductionSummary[];
};
