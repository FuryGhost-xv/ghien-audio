import { listenerIdentity, requireSameOrigin } from '../../accounts/server/auth';
import { recordListeningCompletion } from './listening-completions';
import { changeListeningProgress, readListeningProgress } from './progress';
import { requireUser } from '../../accounts/server/require-user';
import { HttpError, readJsonBody as body } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function listeningRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db } = context;
  if (path === 'listening/progress') {
    if (method !== 'GET' && method !== 'POST') throw new HttpError('Phương thức không được hỗ trợ.', 405);
    const user = await requireUser(db, request);
    const result = method === 'POST'
      ? await changeListeningProgress(db, user.id, await body(request))
      : { accountId: user.id, items: await readListeningProgress(db, user.id) };
    return Response.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  if(path==='listening/completed'&&method==='POST'){requireSameOrigin(request);const actor=await listenerIdentity(db);return Response.json(await recordListeningCompletion(db,actor,await body(request)),{headers:{'Cache-Control':'private, no-store'}});}
  if(path==='progress'){
  if(method==='POST'){requireSameOrigin(request);throw new HttpError('Tiến độ đang nghe chỉ được lưu trên thiết bị. Hãy tải lại trang.',410);}
  if(method!=='GET')throw new HttpError('Phương thức không được hỗ trợ.',405);
  return Response.json({items:[],storage:'device'},{headers:{'Cache-Control':'private, no-store'}});
 }
}
