/** Per-request D1/R2 resources passed to feature handlers; never imported by clients. */
export type ApiContext = {
  request: Request;
  url: URL;
  path: string;
  method: string;
  db: D1Database;
  audio: R2Bucket;
};
