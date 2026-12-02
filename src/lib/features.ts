import "server-only";
import { notFound } from "next/navigation";
import type { FeatureKey } from "./admin/settings";
import { getPublicSettings } from "./site-settings";

export const featureEnabled = async (f: FeatureKey): Promise<boolean> => (await getPublicSettings()).features[f];

/** For pages: a switched-off feature answers exactly like a page that does not exist. */
export async function requireFeature(f: FeatureKey): Promise<void> {
  if (!(await featureEnabled(f))) notFound();
}
