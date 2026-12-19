declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    AZURE_SPEECH_KEY?: string;
    AZURE_SPEECH_REGION?: string;
    GOOGLE_TTS_API_KEY?: string;
    SPEECHIFY_API_KEY?: string;
    GROQ_API_KEY?: string;
    GROQ_TRANSLATION_MODEL?: string;
    GEMINI_API_KEY?: string;
    GEMINI_TRANSLATION_MODEL?: string;
  }
}
