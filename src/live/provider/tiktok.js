import {
  TikTokLiveConnection,
  SignConfig,
  RoomIdRouteConfig,
  IsLiveRouteConfig,
} from 'tiktok-live-connector';
import LiveApi from 'tiktok-live-api-sdk';
import Api from 'tiktok-api-sdk';
// The account-wide signing budget is for connecting to an active stream only.
IsLiveRouteConfig.skipFetchRoomIdFromEulerRoute = true;
RoomIdRouteConfig.skipFetchRoomIdFromEulerRoute = true;
// Do not set SignConfig.apiKey (the library default is process-global).
export function makeConnection(profile, key, reserve) {
  const config = () => ({
    basePath: SignConfig.basePath,
    baseOptions: {
      ...SignConfig.baseOptions,
      headers: { ...SignConfig.baseOptions.headers },
      timeout: 12000,
    },
    apiKey: key || undefined,
  });
  const tiktokLive = new LiveApi(config());
  const sign = tiktokLive.rooms.fetchWebcastURL.bind(tiktokLive.rooms);
  tiktokLive.rooms.fetchWebcastURL = (...args) => {
    if (!reserve()) throw Error('Signing paused');
    return sign(...args);
  };
  return new TikTokLiveConnection(profile, {
    processInitialData: false,
    fetchRoomInfoOnConnect: true,
    webClientOptions: { timeout: { request: 8000 }, retry: { limit: 0 } },
    apiClients: { tiktok: new Api(config()), tiktokLive },
  });
}
