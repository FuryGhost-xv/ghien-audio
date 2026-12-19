import { adminAction } from './admin';
import { requireNovelEditor, requireStaff } from './access';
import { AuthError } from '../../accounts/server/auth';
import { uploadChapterAudio, readAdminChapterAudio } from './admin-chapters';
import { uploadNovelImage, readNovelImage } from './admin-covers';
import { readJsonBody as body } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function adminRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio } = context;
  const coverPath = path.match(/^admin\/novels\/([a-f0-9-]+)\/(cover|background)$/);
  if (coverPath) {
    const user = await requireStaff(db);
    await requireNovelEditor(db,user,coverPath[1]);
    const kind = coverPath[2] === 'background' ? 'background' : 'cover';
    if (method === 'POST') return Response.json(await uploadNovelImage(db, audio, request, user, coverPath[1], kind), { headers: { 'Cache-Control': 'private, no-store' } });
    return readNovelImage(db, audio, request, coverPath[1], kind);
  }
  const uploadPath=path.match(/^admin\/novels\/([a-f0-9-]+)\/chapters\/([a-f0-9-]+)\/audio$/);
  if(uploadPath){const user=await requireStaff(db);return Response.json(await uploadChapterAudio(db,audio,request,user,uploadPath[1],uploadPath[2]),{headers:{'Cache-Control':'private, no-store'}});}
  const adminAudioPath=path.match(/^admin\/chapters\/([a-f0-9-]+)\/audio$/);
  if(adminAudioPath&&['GET','HEAD'].includes(method)){
    const user=await requireStaff(db);
    const chapter=await db.prepare('SELECT novel_id FROM chapters WHERE id=?').bind(adminAudioPath[1]).first<{novel_id:string}>();
    if(!chapter)throw new AuthError('Chương chưa có audio.',404);
    await requireNovelEditor(db,user,chapter.novel_id);
    return readAdminChapterAudio(db,audio,request,adminAudioPath[1]);
  }
  if(path.startsWith('admin/'))return Response.json(await adminAction(db,audio,request,path,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
}
