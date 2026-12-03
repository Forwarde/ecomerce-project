import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const START_TIME_SECONDS = Date.now() / 1000;

type Sample = { labels?: string; value: number | string };

function metric(
  name: string,
  help: string,
  type: "gauge" | "counter",
  samples: Sample[],
): string {
  let out = `# HELP ${name} ${help}\n# TYPE ${name} ${type}\n`;
  for (const sample of samples) {
    out += sample.labels
      ? `${name}{${sample.labels}} ${sample.value}\n`
      : `${name} ${sample.value}\n`;
  }
  return out;
}

/**
 * Минимальная инструментализация приложения в формате Prometheus exposition
 * без внешних зависимостей. Endpoint включён только при METRICS_ENABLED=true
 * (по умолчанию для локального стека в docker-compose) и намеренно не
 * публикуется в production-сборке Dockerfile.
 */
export async function GET(): Promise<NextResponse> {
  if (process.env.METRICS_ENABLED !== "true") {
    return new NextResponse("metrics endpoint disabled", { status: 404 });
  }

  const memory = process.memoryUsage();
  const cpu = process.cpuUsage();
  const version = process.env.npm_package_version ?? "1.0.0";

  const body = [
    metric("atelierflow_up", "AtelierFlow process is running (1 = up)", "gauge", [
      { value: 1 },
    ]),
    metric(
      "atelierflow_build_info",
      "AtelierFlow build information",
      "gauge",
      [{ labels: `version="${version}"`, value: 1 }],
    ),
    metric(
      "process_start_time_seconds",
      "Start time of the process since unix epoch in seconds",
      "gauge",
      [{ value: START_TIME_SECONDS.toFixed(3) }],
    ),
    metric(
      "process_cpu_seconds_total",
      "Total user and system CPU time spent in seconds",
      "counter",
      [{ value: ((cpu.user + cpu.system) / 1_000_000).toFixed(6) }],
    ),
    metric(
      "process_resident_memory_bytes",
      "Resident memory size in bytes",
      "gauge",
      [{ value: memory.rss }],
    ),
    metric("nodejs_heap_size_used_bytes", "Process heap used in bytes", "gauge", [
      { value: memory.heapUsed },
    ]),
    metric(
      "nodejs_heap_size_total_bytes",
      "Process heap total in bytes",
      "gauge",
      [{ value: memory.heapTotal }],
    ),
    metric(
      "nodejs_external_memory_bytes",
      "Process external memory in bytes",
      "gauge",
      [{ value: memory.external }],
    ),
  ].join("");

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
