export type Deployment = "self_host" | "cloud";

export function getDeployment(env: NodeJS.ProcessEnv = process.env): Deployment {
  return env.DEPLOYMENT === "cloud" ? "cloud" : "self_host";
}
