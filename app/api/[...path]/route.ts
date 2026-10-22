import { handleApiRequest } from '../../../server/api';

// App Router entrypoint. Feature modules own the actual endpoint behavior.
export const GET = handleApiRequest;
export const POST = handleApiRequest;
export const PUT = handleApiRequest;
export const DELETE = handleApiRequest;
export const HEAD = handleApiRequest;
