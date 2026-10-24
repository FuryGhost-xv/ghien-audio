declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    DASHSCOPE_API_KEY?: string;
    DASHSCOPE_BASE_URL?: string;
    GROQ_API_KEY?: string;
    GROQ_TRANSLATION_MODEL?: string;
    GEMINI_API_KEY?: string;
    GEMINI_TRANSLATION_MODEL?: string;
    COSYVOICE_TTS_MODEL?: string;
    DASHSCOPE_TTS_VOICE?: string;
  }
}
