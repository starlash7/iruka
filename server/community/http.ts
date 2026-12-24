import { randomUUID } from 'node:crypto';
import type { Database } from '../db/index.ts';
import { authenticateRequest, type TokenVerifier } from '../core/auth.ts';
import { getOrCreateUser } from '../core/accounts.ts';
import { ApiError } from '../core/errors.ts';
import { jsonResponse, errorResponse, readJson, requireId } from '../core/http.ts';
import { createCommunityService } from './index.ts';

export const communityPath =
  /^\/api\/(works\/[^/]+\/(comments(\/[^/]+)?|endings)|studio\/works\/[^/]+\/insights|studio\/insights|me\/notifications(\/read)?)$/;
/** Work comments (public read, signed-in write) and the signed-in user's notifications. */
export function createCommunityHandler({
  db,
  verifyToken,
}: {
  db: Database;
  verifyToken: TokenVerifier;
}) {
  const community = createCommunityService(db);
  const viewer = async (request: Request) =>
    (await getOrCreateUser(db, (await authenticateRequest(request, verifyToken)).privyDid)).id;
  return async (request: Request) => {
    const requestId = randomUUID();
    try {
      const url = new URL(request.url),
        path = url.pathname.replace(/\/$/, ''),
        method = request.method;
      const comments = /^\/api\/works\/([^/]+)\/comments(?:\/([^/]+))?$/.exec(path);
      if (comments) {
        const workId = requireId(comments[1]);
        if (!comments[2] && method === 'GET') {
          const offset = Number(url.searchParams.get('offset') ?? 0);
          if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10000)
            throw new ApiError('INVALID_REQUEST', '목록 범위를 확인해 주세요.');
          return jsonResponse(
            await community.listComments(
              workId,
              request.headers.has('authorization') ? await viewer(request) : null,
              offset,
            ),
            requestId,
          );
        }
        if (!comments[2] && method === 'POST')
          return jsonResponse(
            await community.addComment(
              workId,
              await viewer(request),
              await readJson(request, 4096),
            ),
            requestId,
            201,
          );
        if (comments[2] && method === 'DELETE') {
          await community.removeComment(workId, requireId(comments[2]), await viewer(request));
          return jsonResponse(null, requestId);
        }
      }
      const insights = /^\/api\/studio\/works\/([^/]+)\/insights$/.exec(path);
      if (insights && method === 'GET')
        return jsonResponse(
          await community.workInsights(requireId(insights[1]), await viewer(request)),
          requestId,
        );
      if (path === '/api/studio/insights' && method === 'GET')
        return jsonResponse(await community.ownerInsights(await viewer(request)), requestId);
      const endings = /^\/api\/works\/([^/]+)\/endings$/.exec(path);
      if (endings && method === 'GET')
        return jsonResponse(
          await community.endingCollection(
            requireId(endings[1]),
            request.headers.has('authorization') ? await viewer(request) : null,
          ),
          requestId,
        );
      if (path === '/api/me/notifications' && method === 'GET')
        return jsonResponse(await community.listNotifications(await viewer(request)), requestId);
      if (path === '/api/me/notifications/read' && method === 'POST')
        return jsonResponse(await community.readNotifications(await viewer(request)), requestId);
      throw new ApiError('NOT_FOUND', '경로를 찾을 수 없어요.');
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}
