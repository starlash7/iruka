import { createNodeServer } from './nodeServer.ts';
/** Starts the HTTP server, runs background maintenance on an interval, and shuts down cleanly. Shared by dev and production. */
export function startServer({
  handler,
  allowedOrigins,
  port,
  host,
  maintain,
  maintenanceMs = 15000,
  close,
  label,
  handleSignals = true,
  trustedProxyHops,
  proxySecret,
}: {
  handler: (request: Request) => Promise<Response>;
  allowedOrigins: readonly string[];
  port: number;
  host: string;
  maintain?: () => Promise<void>;
  maintenanceMs?: number;
  close: () => Promise<void>;
  label: string;
  handleSignals?: boolean;
  trustedProxyHops?: number;
  proxySecret?: string;
}) {
  const server = createNodeServer(handler, { allowedOrigins, trustedProxyHops, proxySecret });
  let maintenance: Promise<void> | undefined;
  const runMaintenance = () => {
    if (!maintain || maintenance) return;
    maintenance = maintain()
      .catch(() => console.error('Maintenance failed; retrying next cycle'))
      .finally(() => {
        maintenance = undefined;
      });
  };
  const timer = maintain ? setInterval(runMaintenance, maintenanceMs) : undefined;
  timer?.unref();
  runMaintenance();
  server.once('close', () => clearInterval(timer));
  server.listen(port, host, () => {
    const address = server.address();
    console.log(
      `${label} listening on http://${host}:${typeof address === 'object' && address ? address.port : port}`,
    );
  });
  if (handleSignals)
    for (const signal of ['SIGINT', 'SIGTERM'] as const)
      process.once(signal, () => {
        server.close(
          () =>
            void Promise.resolve(maintenance)
              .then(close)
              .then(
                () => process.exit(0),
                () => process.exit(1),
              ),
        );
        server.closeAllConnections();
      });
  return server;
}
