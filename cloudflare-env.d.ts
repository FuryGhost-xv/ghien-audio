declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    DASHSCOPE_API_KEY?: string;
    DASHSCOPE_BASE_URL?: string;
    QWEN_TRANSLATION_MODEL?: string;
    COSYVOICE_TTS_MODEL?: string;
    DASHSCOPE_TTS_VOICE?: string;
  }
}
