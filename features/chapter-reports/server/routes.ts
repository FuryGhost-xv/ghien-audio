import { submitChapterReport } from './reports';
import { readJsonBody } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';

export async function chapterReportRoutes({path,method,request,db}: ApiContext): Promise<Response | undefined> {
  if(path !== 'chapter-reports') return;
  return Response.json(await submitChapterReport(db,request,method === 'POST' ? await readJsonBody(request) : undefined),{headers:{'Cache-Control':'private, no-store'}});
}
