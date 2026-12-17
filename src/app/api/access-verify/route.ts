import { NextResponse } from 'next/server';
import { prisma } from '../../../lib/prisma';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const erpUrlSetting = await prisma.shopSetting.findUnique({ where: { key: 'erp_suite_url' } });
    const rawUrl = erpUrlSetting?.value || process.env.ERP_SUITE_URL || 'https://donauton-suite.de';
    let erpUrlBase = new URL(rawUrl).origin;
    if (
      process.env.NODE_ENV === 'production' &&
      (erpUrlBase.includes('localhost') || erpUrlBase.includes('127.0.0.1'))
    ) {
      erpUrlBase = 'https://donauton-suite.de';
    }
    const erpKey = 'DONAUTON_SHOP_SECRET_123';

    const res = await fetch(`${erpUrlBase}/api/v1/shop/access-verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${erpKey}`,
      },
      body: JSON.stringify({
        groupId: body.groupId || null,
        workId: body.workId || null,
        sku: body.sku || null,
        code: body.code || '',
        organizationName: body.organizationName || null,
      }),
      cache: 'no-store',
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.ok ? 200 : res.status });
  } catch (error: any) {
    console.error('[POST /api/access-verify] Error:', error);
    return NextResponse.json(
      {
        success: false,
        valid: false,
        error: 'Verbindung zur Berechtigungsprüfung fehlgeschlagen. Bitte versuche es gleich erneut.',
      },
      { status: 500 }
    );
  }
}
