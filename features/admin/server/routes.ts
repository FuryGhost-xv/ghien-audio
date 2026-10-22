import { adminAction, requireAdmin } from './admin';
import { uploadChapterAudio, readAdminChapterAudio } from './admin-chapters';
import { readJsonBody as body } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function adminRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio } = context;
  const uploadPath=path.match(/^admin\/novels\/([a-f0-9-]+)\/chapters\/([a-f0-9-]+)\/audio$/);
  if(uploadPath){const user=await requireAdmin(db);return Response.json(await uploadChapterAudio(db,audio,request,user,uploadPath[1],uploadPath[2]),{headers:{'Cache-Control':'private, no-store'}});}
  const adminAudioPath=path.match(/^admin\/chapters\/([a-f0-9-]+)\/audio$/);
  if(adminAudioPath&&['GET','HEAD'].includes(method)){await requireAdmin(db);return readAdminChapterAudio(db,audio,request,adminAudioPath[1]);}
  if(path.startsWith('admin/'))return Response.json(await adminAction(db,audio,request,path,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
}
