import { VERSION } from "../version.js";

export const APP_NAME = "reviewbaton";
export const APP_LICENSE = "MIT";
export const APP_AUTHOR = "middiu";
export const APP_REPO = "https://github.com/middiu/reviewbaton";
export const APP_REPO_LABEL = "github.com/middiu/reviewbaton";

export function bannerText(): string {
  return `${APP_NAME}  ·  v${VERSION}  ·  ${APP_LICENSE}  ·  ${APP_AUTHOR}  ·  ${APP_REPO_LABEL}`;
}
