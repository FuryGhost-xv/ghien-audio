import { authAction } from './auth';
import { profileAction, memberBadgeAction, uploadProfileImage, readProfileImage } from './profile';
import { readJsonBody as body } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function accountsRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio } = context;
  if(path.startsWith('profile/media/')&&['GET','HEAD'].includes(method))return await readProfileImage(db,audio,request,path.slice(14));
  if(path==='profile/avatar'||path==='profile/banner')return Response.json(await uploadProfileImage(db,audio,request,path.endsWith('avatar')?'avatar':'banner'),{headers:{'Cache-Control':'private, no-store'}});
  if(path==='profile/badge')return Response.json(await memberBadgeAction(db,request,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
  if(path==='profile')return Response.json(await profileAction(db,request,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
  if(path.startsWith('auth/'))return Response.json(await authAction(db,request,path,request.method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
}
