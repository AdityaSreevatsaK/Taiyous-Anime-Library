import { handleAnimeApi, type AnimeEnv } from '../../src/server/animeApi';
export const onRequest = (context:{request:Request;env:AnimeEnv}) => handleAnimeApi(context.request,context.env);
