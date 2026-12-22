import { TikTokLiveConnection, SignConfig } from 'tiktok-live-connector';
import LiveApi from 'tiktok-live-api-sdk';
import Api from 'tiktok-api-sdk';
// Do not set SignConfig.apiKey (the library default is process-global).
export function makeConnection(profile, key) {
  const config = () => ({
    basePath: SignConfig.basePath,
    baseOptions: {
      ...SignConfig.baseOptions,
      headers: { ...SignConfig.baseOptions.headers },
      timeout: 12000,
    },
    apiKey: key || undefined,
  });
  return new TikTokLiveConnection(profile, {
    processInitialData: false,
    fetchRoomInfoOnConnect: true,
    apiClients: { tiktok: new Api(config()), tiktokLive: new LiveApi(config()) },
  });
}
