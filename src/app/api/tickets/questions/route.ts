import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const idsParam = searchParams.get('ids');
    if (!idsParam) {
      return NextResponse.json({ questions: {} });
    }

    const ids = idsParam.split(',').map(s => s.trim()).filter(Boolean);
    if (ids.length === 0) {
      return NextResponse.json({ questions: {} });
    }

    const products = await prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, sizes: true, variantsJson: true }
    });

    const questionsMap: Record<string, { id: string, label: string, required: boolean }[]> = {};

    for (const prod of products) {
      let questions: any[] = [];
      const raw = prod.sizes || prod.variantsJson;
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            questions = parsed
              .filter((q: any) => q && typeof q === 'object' && (q.label || q.key))
              .map((q: any, idx: number) => ({
                id: q.id || `q_${idx}`,
                label: (q.label || q.key || '').trim(),
                required: !!q.required
              }))
              .filter(q => q.label.length > 0);
          }
        } catch (e) {
          // ignore parsing error
        }
      }
      questionsMap[prod.id] = questions;
    }

    return NextResponse.json({ questions: questionsMap });
  } catch (err: any) {
    console.error("Error in /api/tickets/questions:", err);
    return NextResponse.json({ questions: {} });
  }
}
