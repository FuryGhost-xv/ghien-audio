import { commentsAction } from './comments';
import { readJsonBody } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function commentsRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db } = context;
  if(path==='comments')return Response.json(await commentsAction(db,request,method==='POST'?await readJsonBody(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
}
