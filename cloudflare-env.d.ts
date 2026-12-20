declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    SPEECHIFY_API_KEY?: string;
    GROQ_API_KEY?: string;
    GROQ_TRANSLATION_MODEL?: string;
    GEMINI_API_KEY?: string;
    GEMINI_TRANSLATION_MODEL?: string;
  }
}
