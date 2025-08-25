import { promises as fs } from "fs";
import path from "path";
import { NextRequest } from "next/server";

type DayEntry = {
    id: number;
    date: string; // YYYY-MM-DD
    productive: boolean;
};

const filePath = path.join(process.cwd(), "src", "app", "api", "data", "days.json");

// =========================
// Função auxiliar para garantir que o ficheiro existe
// =========================
async function ensureFileExists() {
    try {
        await fs.access(filePath);
    } catch {
        // Se não existir, cria com array vazio
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, JSON.stringify([], null, 2));
    }
}

export async function GET() {
    await ensureFileExists();
    const file = await fs.readFile(filePath, "utf-8");
    const data: DayEntry[] = JSON.parse(file);
    return new Response(JSON.stringify(data), { status: 200 });
}

export async function POST(req: NextRequest) {
    await ensureFileExists();

    const { productive } = (await req.json()) as { productive: boolean };
    const file = await fs.readFile(filePath, "utf-8");
    let data: DayEntry[] = JSON.parse(file);

    const today = new Date().toISOString().split("T")[0];

    // Verifica se já existe entrada para hoje
    const alreadyExists = data.some((entry) => entry.date === today);
    if (alreadyExists) {
        return new Response(
            JSON.stringify({ error: "Entry for today already exists." }),
            { status: 400 }
        );
    }

    // =========================
    // Normalizar histórico
    // =========================
    if (data.length > 0) {
        // Ordena pela data
        data.sort((a, b) => a.date.localeCompare(b.date));

        const firstDate = new Date(data[0].date);
        const endDate = new Date(today);

        const allDates: string[] = [];
        let cursor = new Date(firstDate);

        while (cursor <= endDate) {
            allDates.push(cursor.toISOString().split("T")[0]);
            cursor.setDate(cursor.getDate() + 1);
        }

        // Constrói mapa de datas já existentes
        const map = new Map(data.map((d) => [d.date, d]));

        // Reconstrói array com todos os dias
        data = allDates.map((date) =>
            map.has(date)
                ? map.get(date)!
                : {
                    id: Date.now() + Math.random(),
                    date,
                    productive: false,
                }
        );
    }

    // =========================
    // Adiciona o dia de hoje
    // =========================
    const newEntry: DayEntry = {
        id: Date.now(),
        date: today,
        productive,
    };

    const idx = data.findIndex((d) => d.date === today);
    if (idx >= 0) data[idx] = newEntry;
    else data.push(newEntry);

    // Salva no ficheiro
    await fs.writeFile(filePath, JSON.stringify(data, null, 2));

    return new Response(JSON.stringify(newEntry), { status: 201 });
}
