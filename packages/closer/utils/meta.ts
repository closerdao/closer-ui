import { throwApiError, trpc } from './trpc';

export type Country = {
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
};

export type UrlPreview = {
  title?: string;
  description?: string;
  image?: string;
  url: string;
};

export const fetchCountries = async (): Promise<Country[]> => {
  return trpc.meta.countries.query().catch(throwApiError);
};

export const fetchUrlPreview = async (url: string): Promise<UrlPreview> => {
  return trpc.meta.urlPreview.query({ url }).catch(throwApiError);
};
