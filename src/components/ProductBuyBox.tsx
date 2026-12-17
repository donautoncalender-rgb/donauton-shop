'use client';

import { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-hot-toast';
import AddToCartButton from './AddToCartButton';
import { useCart, CartSelectedPart, CartAccessVerification } from '../context/CartContext';

interface AccessConfig {
  groupId: string;
  groupName: string;
  workId?: string;
  accessMode: 'EXCLUSIVE_FREE' | 'PUBLIC_PAID_MEMBER_FREE';
  validationMode: 'ID_AND_NAME' | 'CODE_ONLY';
  codeLabel: string;
  nameLabel: string;
  shopNotice: string;
}

interface DigitalPartOption {
  id: string;
  instrument: string;
  count?: number;
}

interface ProductBuyBoxProps {
  product: {
    id: string;
    suiteWorkId?: string | null;
    title: string;
    price: string;
    image: string;
    stockStatus: string;
    hasDigitalDownload: boolean;
    digitalPrice: number | null;
    publisher?: string | null;
    variantsJson?: string | null;
    sku?: string | null;
    category?: string | null;
    discountPercent?: number;
    badge?: string | null;
    accessConfigJson?: string | null;
    digitalPartsJson?: string | null;
    hasCompletePackageAsset?: boolean;
  };
}

export default function ProductBuyBox({ product }: ProductBuyBoxProps) {
  const { addToCart, openCart } = useCart();

  const accessConfig: AccessConfig | null = useMemo(() => {
    if (!product.accessConfigJson) return null;
    try {
      return JSON.parse(product.accessConfigJson);
    } catch {
      return null;
    }
  }, [product.accessConfigJson]);

  const digitalParts: DigitalPartOption[] = useMemo(() => {
    if (!product.digitalPartsJson) return [];
    try {
      const parsed = JSON.parse(product.digitalPartsJson);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [product.digitalPartsJson]);

  const variants = useMemo(() => {
    if (!product.variantsJson) return [];
    try {
      const parsed = JSON.parse(product.variantsJson);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [product.variantsJson]);

  const options =
    variants.length > 0
      ? variants
      : [
          {
            id: 'parent',
            title: 'Komplette Ausgabe (Partitur & Stimmen)',
            sku: product.sku || '',
            price: product.price,
            stockStatus: product.stockStatus,
          },
        ];

  const [selectedOptionId, setSelectedOptionId] = useState<string>(options[0].id);
  const selectedOption = options.find((opt: any) => opt.id === selectedOptionId) || options[0];

  const cleanPhysPrice = (selectedOption.price || '0')
    .toString()
    .toLowerCase()
    .replace('kostenlos', '0')
    .replace('auf anfrage', '0')
    .replace(' €', '')
    .replace(',', '.')
    .replace(/[^0-9.-]/g, '');
  let physicalOriginalPrice = parseFloat(cleanPhysPrice);
  if (isNaN(physicalOriginalPrice)) physicalOriginalPrice = 0;

  const optionDiscountPercent =
    selectedOption.discountPercent !== undefined
      ? selectedOption.discountPercent
      : product.discountPercent || 0;

  const physicalPrice =
    optionDiscountPercent > 0
      ? physicalOriginalPrice * (1 - optionDiscountPercent / 100)
      : physicalOriginalPrice;

  let digitalOriginalPrice = 0;
  if (product.digitalPrice !== null && product.digitalPrice !== undefined) {
    digitalOriginalPrice = product.digitalPrice;
  } else {
    const cleanDigPrice = (product.price || '0')
      .toString()
      .toLowerCase()
      .replace('kostenlos', '0')
      .replace('auf anfrage', '0')
      .replace(' €', '')
      .replace(',', '.')
      .replace(/[^0-9.-]/g, '');
    digitalOriginalPrice = parseFloat(cleanDigPrice);
    if (isNaN(digitalOriginalPrice)) digitalOriginalPrice = 0;
  }

  const parentDiscountPercent = product.discountPercent || 0;
  const digitalPriceVal =
    parentDiscountPercent > 0
      ? digitalOriginalPrice * (1 - parentDiscountPercent / 100)
      : digitalOriginalPrice;

  const isExclusiveMember = accessConfig?.accessMode === 'EXCLUSIVE_FREE';
  const isOptionalMemberFree = accessConfig?.accessMode === 'PUBLIC_PAID_MEMBER_FREE';
  const isDigitalOnly =
    isExclusiveMember ||
    (product.hasDigitalDownload && (physicalPrice === 0 || product.price === 'Auf Anfrage'));

  const [variant, setVariant] = useState<'Physisch' | 'Digital'>(
    isDigitalOnly ? 'Digital' : 'Physisch'
  );
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    if (isDigitalOnly && variant === 'Physisch') {
      setVariant('Digital');
    }
  }, [isDigitalOnly, variant]);

  // Digital Scope: Komplettpaket vs. Einzelne Stimmen auswählen
  const [digitalScope, setDigitalScope] = useState<'COMPLETE' | 'PARTS'>('COMPLETE');
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [partSearch, setPartSearch] = useState<string>('');

  // Member / Voucher Verification State
  const [memberCode, setMemberCode] = useState<string>('');
  const [memberOrgName, setMemberOrgName] = useState<string>('');
  const [showOptionalMemberBox, setShowOptionalMemberBox] = useState<boolean>(false);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedAccess, setVerifiedAccess] = useState<CartAccessVerification | null>(null);

  // Restore saved session credentials for this group (so Heft 2..6 are pre-filled automatically!)
  useEffect(() => {
    if (!accessConfig?.groupId) return;
    try {
      const saved = sessionStorage.getItem(`donauton_access_${accessConfig.groupId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.code) setMemberCode(parsed.code);
        if (parsed.organizationName) setMemberOrgName(parsed.organizationName);
      }
    } catch {}
  }, [accessConfig?.groupId]);

  const togglePartSelection = (partId: string) => {
    setSelectedPartIds((prev) =>
      prev.includes(partId) ? prev.filter((id) => id !== partId) : [...prev, partId]
    );
  };

  const filteredDigitalParts = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    if (!q) return digitalParts;
    return digitalParts.filter((p) => p.instrument.toLowerCase().includes(q));
  }, [digitalParts, partSearch]);

  const effectiveMemberFreeActive =
    isExclusiveMember || (isOptionalMemberFree && Boolean(verifiedAccess));

  const baseCurrentPrice = variant === 'Physisch' ? physicalPrice : digitalPriceVal;
  const currentPrice = effectiveMemberFreeActive ? 0 : baseCurrentPrice;
  const currentPriceStr =
    currentPrice === 0 ? '0,00' : currentPrice.toFixed(2).replace('.', ',');

  const stockStatus = variant === 'Digital' ? 'instock' : selectedOption.stockStatus;

  const selectedPartsObjects: CartSelectedPart[] = useMemo(() => {
    if (variant !== 'Digital' || digitalScope !== 'PARTS') return [];
    return digitalParts
      .filter((p) => selectedPartIds.includes(p.id))
      .map((p) => ({ id: p.id, instrument: p.instrument }));
  }, [variant, digitalScope, digitalParts, selectedPartIds]);

  const cartTitle = useMemo(() => {
    if (variant === 'Digital') {
      if (digitalScope === 'PARTS' && selectedPartsObjects.length > 0) {
        const previewNames =
          selectedPartsObjects.length <= 2
            ? selectedPartsObjects.map((p) => p.instrument).join(', ')
            : `${selectedPartsObjects.length} ausgewählte Stimmen`;
        return `${product.title} – ${previewNames} (PDF Download)`;
      }
      return `${product.title} (PDF Download)`;
    }
    return selectedOption.id === 'parent'
      ? product.title
      : `${product.title} - ${selectedOption.title}`;
  }, [variant, digitalScope, selectedPartsObjects, product.title, selectedOption]);

  const cartSku = variant === 'Digital' ? product.sku || null : selectedOption.sku || product.sku || null;

  async function runAccessVerification(): Promise<CartAccessVerification | null> {
    if (!accessConfig) return null;

    const cleanCode = memberCode.trim();
    const cleanOrg = memberOrgName.trim();

    if (!cleanCode) {
      setVerifyError(`Bitte gib deine ${accessConfig.codeLabel} ein.`);
      return null;
    }
    if (accessConfig.validationMode === 'ID_AND_NAME' && cleanOrg.length < 2) {
      setVerifyError(`Bitte gib zusätzlich den ${accessConfig.nameLabel} ein.`);
      return null;
    }

    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch('/api/access-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupId: accessConfig.groupId,
          workId: product.suiteWorkId || accessConfig.workId || null,
          sku: product.sku || null,
          code: cleanCode,
          organizationName: cleanOrg || null,
        }),
      });
      const data = await res.json();
      if (!data.valid) {
        setVerifyError(
          data.error ||
            'Die eingegebenen Berechtigungsdaten konnten nicht bestätigt werden.'
        );
        setVerifiedAccess(null);
        return null;
      }

      const verifiedObj: CartAccessVerification = {
        groupId: data.groupId || accessConfig.groupId,
        groupName: data.groupName || accessConfig.groupName,
        code: data.code || cleanCode,
        organizationName: data.officialOrganizationName || cleanOrg || null,
      };
      setVerifiedAccess(verifiedObj);

      try {
        sessionStorage.setItem(
          `donauton_access_${accessConfig.groupId}`,
          JSON.stringify({
            code: verifiedObj.code,
            organizationName: verifiedObj.organizationName || cleanOrg,
          })
        );
        if (verifiedObj.organizationName) {
          sessionStorage.setItem('donauton_verified_company', verifiedObj.organizationName);
        }
      } catch {}

      return verifiedObj;
    } catch {
      setVerifyError('Verbindungsfehler bei der Prüfung. Bitte versuche es erneut.');
      return null;
    } finally {
      setVerifying(false);
    }
  }

  async function handleCustomAddToCart() {
    if (product.badge === 'Ausverkauft') return;

    if (variant === 'Digital' && digitalScope === 'PARTS' && selectedPartsObjects.length === 0) {
      setVerifyError(
        'Bitte wähle mindestens eine Stimme aus oder wähle oben „Komplettpaket“.'
      );
      return;
    }

    let finalVerification: CartAccessVerification | null = verifiedAccess;

    if (isExclusiveMember) {
      finalVerification = await runAccessVerification();
      if (!finalVerification) return;
    } else if (isOptionalMemberFree && showOptionalMemberBox && memberCode.trim() && !verifiedAccess) {
      finalVerification = await runAccessVerification();
      if (!finalVerification) return;
    }

    const finalPrice =
      isExclusiveMember || (isOptionalMemberFree && finalVerification) ? 0 : baseCurrentPrice;

    addToCart({
      id: product.id.toString(),
      suiteWorkId: product.suiteWorkId || accessConfig?.workId || null,
      title: cartTitle,
      price: finalPrice,
      quantity: variant === 'Digital' ? 1 : quantity,
      variant,
      image: product.image,
      publisher: product.publisher || null,
      sku: cartSku,
      category: product.category || null,
      selectedParts:
        variant === 'Digital' && digitalScope === 'PARTS' ? selectedPartsObjects : null,
      accessVerification: finalVerification,
    });

    toast.success(
      finalVerification
        ? `Berechtigung bestätigt (${finalVerification.organizationName || finalVerification.code}) – Artikel im Warenkorb!`
        : `${cartTitle} wurde in den Warenkorb gelegt.`,
      { duration: 3500 }
    );
    openCart();
  }

  const useCustomCartFlow =
    Boolean(accessConfig) || (variant === 'Digital' && digitalParts.length > 0);

  return (
    <div
      style={{
        background: '#f5f5f5',
        border: '1px solid #e1e1e1',
        borderRadius: '8px',
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* PROMINENT ACCESS / ASSOCIATION NOTICE BANNER */}
      {accessConfig && (
        <div
          style={{
            marginBottom: '1.25rem',
            padding: '0.95rem 1rem',
            background: isExclusiveMember ? '#fef2f2' : '#eff6ff',
            border: isExclusiveMember ? '1px solid #fecaca' : '1px solid #bfdbfe',
            borderLeft: isExclusiveMember ? '4px solid var(--accent)' : '4px solid #2563eb',
            borderRadius: '6px',
            color: isExclusiveMember ? '#7f1d1d' : '#1e3a8a',
            fontSize: '0.9rem',
            lineHeight: 1.45,
          }}
        >
          <div
            style={{
              fontWeight: 800,
              fontSize: '0.78rem',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '0.25rem',
              color: isExclusiveMember ? 'var(--accent)' : '#1d4ed8',
            }}
          >
            {isExclusiveMember ? `Exklusiv: ${accessConfig.groupName}` : `Mitglieder-Vorteil: ${accessConfig.groupName}`}
          </div>
          <div style={{ fontWeight: 600 }}>{accessConfig.shopNotice}</div>
        </div>
      )}

      {/* Variant Selector (Physical vs Digital) */}
      {product.hasDigitalDownload && !isDigitalOnly && (
        <div
          style={{
            display: 'flex',
            gap: '0.5rem',
            marginBottom: '1.25rem',
            background: '#e2e8f0',
            padding: '4px',
            borderRadius: '8px',
          }}
        >
          <button
            type="button"
            onClick={() => setVariant('Physisch')}
            style={{
              flex: 1,
              padding: '0.75rem',
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '0.9rem',
              background: variant === 'Physisch' ? 'white' : 'transparent',
              color: variant === 'Physisch' ? '#000' : '#4a5568',
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.2s',
              boxShadow: variant === 'Physisch' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none',
            }}
          >
            Gedruckte Ausgabe
          </button>
          <button
            type="button"
            onClick={() => setVariant('Digital')}
            style={{
              flex: 1,
              padding: '0.75rem',
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '0.9rem',
              background: variant === 'Digital' ? 'white' : 'transparent',
              color: variant === 'Digital' ? '#000' : '#4a5568',
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.2s',
              boxShadow: variant === 'Digital' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none',
            }}
          >
            Digitaler Download (PDF)
          </button>
        </div>
      )}

      {/* Digital-only Info Badge (when no accessConfig banner already explains it) */}
      {isDigitalOnly && !accessConfig && (
        <div
          style={{
            marginBottom: '1.25rem',
            padding: '0.8rem',
            background: '#f0fdf4',
            color: '#166534',
            borderRadius: '6px',
            fontWeight: 600,
            fontSize: '0.92rem',
            border: '1px solid #bbf7d0',
            textAlign: 'center',
          }}
        >
          Dieses Produkt ist als digitaler Download (PDF) verfügbar.
        </div>
      )}

      {/* DIGITAL DOWNLOAD SCOPE: KOMPLETTPAKET VS. EINZELNE STIMMEN */}
      {variant === 'Digital' && digitalParts.length > 0 && (
        <div
          style={{
            marginBottom: '1.25rem',
            background: 'white',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '0.9rem',
          }}
        >
          <label
            style={{
              display: 'block',
              fontSize: '0.78rem',
              fontWeight: 800,
              color: '#334155',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '0.6rem',
            }}
          >
            Download-Auswahl (Komplettpaket oder Einzelstimmen)
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.45rem',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setDigitalScope('COMPLETE');
                setVerifyError(null);
              }}
              style={{
                padding: '0.65rem 0.5rem',
                borderRadius: '6px',
                border:
                  digitalScope === 'COMPLETE'
                    ? '2px solid var(--accent)'
                    : '1px solid #cbd5e1',
                background: digitalScope === 'COMPLETE' ? '#fef2f2' : '#f8fafc',
                color: digitalScope === 'COMPLETE' ? 'var(--accent)' : '#334155',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                textAlign: 'center',
              }}
            >
              Komplettpaket
              <span
                style={{
                  display: 'block',
                  fontSize: '0.7rem',
                  fontWeight: 500,
                  opacity: 0.85,
                }}
              >
                Alle Stimmen & Partitur
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDigitalScope('PARTS');
                setVerifyError(null);
              }}
              style={{
                padding: '0.65rem 0.5rem',
                borderRadius: '6px',
                border:
                  digitalScope === 'PARTS'
                    ? '2px solid var(--accent)'
                    : '1px solid #cbd5e1',
                background: digitalScope === 'PARTS' ? '#fef2f2' : '#f8fafc',
                color: digitalScope === 'PARTS' ? 'var(--accent)' : '#334155',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                textAlign: 'center',
              }}
            >
              Stimmen auswählen
              <span
                style={{
                  display: 'block',
                  fontSize: '0.7rem',
                  fontWeight: 500,
                  opacity: 0.85,
                }}
              >
                {digitalParts.length} Einzelstimmen
              </span>
            </button>
          </div>

          {digitalScope === 'PARTS' && (
            <div style={{ marginTop: '0.8rem' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.45rem',
                  fontSize: '0.78rem',
                }}
              >
                <span style={{ fontWeight: 700, color: '#475569' }}>
                  {selectedPartIds.length} ausgewählt
                </span>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => setSelectedPartIds(digitalParts.map((p) => p.id))}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent)',
                      fontWeight: 700,
                      fontSize: '0.76rem',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Alle wählen
                  </button>
                  {selectedPartIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedPartIds([])}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#64748b',
                        fontWeight: 600,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Leeren
                    </button>
                  )}
                </div>
              </div>

              {digitalParts.length > 8 && (
                <input
                  type="text"
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                  placeholder="Stimme filtern (z. B. Flügelhorn, Tuba...)"
                  style={{
                    width: '100%',
                    padding: '0.45rem 0.65rem',
                    fontSize: '0.82rem',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    marginBottom: '0.5rem',
                    background: '#f8fafc',
                  }}
                />
              )}

              <div
                style={{
                  maxHeight: '190px',
                  overflowY: 'auto',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  background: '#f8fafc',
                }}
              >
                {filteredDigitalParts.map((p) => {
                  const checked = selectedPartIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.55rem',
                        padding: '0.45rem 0.65rem',
                        borderBottom: '1px solid #edf2f7',
                        cursor: 'pointer',
                        fontSize: '0.85rem',
                        fontWeight: checked ? 700 : 500,
                        background: checked ? '#fef2f2' : 'transparent',
                        color: checked ? '#991b1b' : '#1e293b',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePartSelection(p.id)}
                        style={{ accentColor: 'var(--accent)', width: '15px', height: '15px' }}
                      />
                      <span>{p.instrument}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Physical Voice Selection Dropdown */}
      {variants.length > 0 && variant === 'Physisch' && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            marginBottom: '1.25rem',
          }}
        >
          <label
            style={{
              fontSize: '0.85rem',
              fontWeight: 600,
              color: '#4a5568',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Ausführung / Stimme
          </label>
          <select
            value={selectedOptionId}
            onChange={(e) => setSelectedOptionId(e.target.value)}
            style={{
              fontFamily: 'inherit',
              width: '100%',
              height: '42px',
              padding: '0 0.8rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              background: 'white',
              fontSize: '0.95rem',
              fontWeight: 600,
              color: '#1e293b',
              outline: 'none',
              cursor: 'pointer',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            }}
          >
            {options.map((opt: any) => {
              const optDiscount =
                opt.discountPercent !== undefined
                  ? opt.discountPercent
                  : product.discountPercent || 0;
              const optCleanPrice = (opt.price || '0')
                .toString()
                .toLowerCase()
                .replace('kostenlos', '0')
                .replace(' €', '')
                .replace(',', '.')
                .replace(/[^0-9.-]/g, '');
              const optOriginal = parseFloat(optCleanPrice);
              const optDiscounted =
                optDiscount > 0 && !isNaN(optOriginal)
                  ? optOriginal * (1 - optDiscount / 100)
                  : optOriginal;
              const optPriceStr =
                optDiscount > 0 && !isNaN(optOriginal)
                  ? `${optDiscounted.toFixed(2).replace('.', ',')} € (statt ${opt.price})`
                  : opt.price;
              return (
                <option key={opt.id} value={opt.id} style={{ fontFamily: 'inherit' }}>
                  {opt.title} ({optPriceStr})
                </option>
              );
            })}
          </select>
        </div>
      )}

      {/* PRICE DISPLAY */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.2rem',
          marginBottom: '0.85rem',
        }}
      >
        {isOptionalMemberFree && verifiedAccess && baseCurrentPrice > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ textDecoration: 'line-through', color: '#888', fontSize: '1.15rem' }}>
              {baseCurrentPrice.toFixed(2).replace('.', ',')} €
            </span>
            <span
              style={{
                background: '#16a34a',
                color: 'white',
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: '4px',
                textTransform: 'uppercase',
              }}
            >
              Mitglieder-Freigabe (0 €)
            </span>
          </div>
        )}

        {(variant === 'Physisch' ? optionDiscountPercent : parentDiscountPercent) > 0 &&
          currentPrice > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ textDecoration: 'line-through', color: '#888', fontSize: '1.2rem' }}>
                {(variant === 'Physisch' ? physicalOriginalPrice : digitalOriginalPrice)
                  .toFixed(2)
                  .replace('.', ',')}{' '}
                €
              </span>
              <span
                style={{
                  background: 'var(--accent)',
                  color: 'white',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                -{variant === 'Physisch' ? optionDiscountPercent : parentDiscountPercent}%
              </span>
            </div>
          )}

        <div
          style={{
            fontSize: '2.6rem',
            fontWeight: 900,
            color:
              currentPrice === 0
                ? '#15803d'
                : (variant === 'Physisch' ? optionDiscountPercent : parentDiscountPercent) > 0
                ? 'var(--accent)'
                : '#111',
            lineHeight: 1,
          }}
        >
          {currentPrice === 0 ? (
            <>
              Kostenlos{' '}
              <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#475569' }}>
                (0,00 €)
              </span>
            </>
          ) : (
            <>
              {currentPriceStr}{' '}
              <span style={{ fontSize: '1.8rem', verticalAlign: 'top' }}>€</span>
            </>
          )}
        </div>
      </div>

      <div style={{ fontSize: '0.8rem', color: '#666', marginBottom: '1.2rem' }}>
        inkl. MwSt.{' '}
        <a href="/versand" style={{ color: '#0066cc', textDecoration: 'none' }}>
          {variant === 'Digital' ? 'Keine Versandkosten' : 'zzgl. Versandkosten'}
        </a>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          marginBottom: '1.25rem',
        }}
      >
        <div
          style={{
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            background: variant === 'Digital' || stockStatus === 'instock' ? '#00a651' : '#eab308',
            flexShrink: 0,
            marginTop: '3px',
            position: 'relative',
          }}
        >
          {variant === 'Digital' || stockStatus === 'instock' ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ position: 'absolute', top: '2px', left: '2px', width: '12px', height: '12px' }}
            >
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ position: 'absolute', top: '2px', left: '2px', width: '12px', height: '12px' }}
            >
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
          )}
        </div>
        <div>
          <strong
            style={{
              color: variant === 'Digital' || stockStatus === 'instock' ? '#00a651' : '#eab308',
              fontSize: '0.95rem',
              display: 'block',
            }}
          >
            {variant === 'Digital'
              ? 'Sofort nach Abschluss als Download verfügbar'
              : stockStatus === 'instock'
              ? 'Sofort lieferbar'
              : 'Auf Anfrage'}
          </strong>
        </div>
      </div>

      {/* Quantity Selector - Show only for Physical sheets */}
      {variant === 'Physisch' && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            marginBottom: '1.25rem',
          }}
        >
          <label
            style={{
              fontSize: '0.85rem',
              fontWeight: 600,
              color: '#4a5568',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Menge
          </label>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              width: '120px',
              height: '40px',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              background: 'white',
              overflow: 'hidden',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            }}
          >
            <button
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              type="button"
              style={{
                width: '35px',
                height: '100%',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: '1.2rem',
                fontWeight: 600,
                color: '#4a5568',
              }}
            >
              -
            </button>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => {
                const val = parseInt(e.target.value);
                setQuantity(isNaN(val) || val < 1 ? 1 : val);
              }}
              style={{
                flex: 1,
                width: '100%',
                height: '100%',
                border: 'none',
                textAlign: 'center',
                fontSize: '1.1rem',
                fontWeight: 700,
                color: '#1e293b',
                outline: 'none',
                background: 'transparent',
              }}
            />
            <button
              onClick={() => setQuantity((q) => q + 1)}
              type="button"
              style={{
                width: '35px',
                height: '100%',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: '1.2rem',
                fontWeight: 600,
                color: '#4a5568',
              }}
            >
              +
            </button>
          </div>
        </div>
      )}

      {/* VEREINS-ID & VEREINSNAME INPUT GATE (EXCLUSIVE OR OPTIONAL UNLOCK) */}
      {accessConfig && (
        <div
          style={{
            marginBottom: '1.1rem',
            background: 'white',
            border: verifiedAccess ? '1.5px solid #16a34a' : '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '1rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          {isOptionalMemberFree && !showOptionalMemberBox && !verifiedAccess ? (
            <button
              type="button"
              onClick={() => setShowOptionalMemberBox(true)}
              style={{
                width: '100%',
                background: 'none',
                border: 'none',
                color: 'var(--accent)',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: 'pointer',
                textAlign: 'left',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 0,
              }}
            >
              <span>{accessConfig.codeLabel} vorhanden? Kostenlos freischalten</span>
              <span>→</span>
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.4px',
                  color: '#1e293b',
                }}
              >
                {isExclusiveMember
                  ? 'Berechtigungsnachweis für den kostenlosen Download'
                  : 'Kostenlose Mitglieder- / Gutschein-Freischaltung'}
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: '#475569',
                    marginBottom: '0.3rem',
                  }}
                >
                  {accessConfig.codeLabel} *
                </label>
                <input
                  type="text"
                  value={memberCode}
                  onChange={(e) => {
                    setMemberCode(e.target.value);
                    setVerifiedAccess(null);
                    setVerifyError(null);
                  }}
                  placeholder={`z. B. ${accessConfig.codeLabel} eingeben`}
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.75rem',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    background: '#f8fafc',
                  }}
                />
              </div>

              {accessConfig.validationMode === 'ID_AND_NAME' && (
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      color: '#475569',
                      marginBottom: '0.3rem',
                    }}
                  >
                    {accessConfig.nameLabel} *
                  </label>
                  <input
                    type="text"
                    value={memberOrgName}
                    onChange={(e) => {
                      setMemberOrgName(e.target.value);
                      setVerifiedAccess(null);
                      setVerifyError(null);
                    }}
                    placeholder="z. B. Musikverein Musterdorf e.V."
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.75rem',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      fontSize: '0.95rem',
                      fontWeight: 600,
                      background: '#f8fafc',
                    }}
                  />
                </div>
              )}

              {isOptionalMemberFree && !verifiedAccess && (
                <button
                  type="button"
                  disabled={verifying}
                  onClick={runAccessVerification}
                  style={{
                    padding: '0.55rem 0.85rem',
                    borderRadius: '6px',
                    border: '1px solid var(--accent)',
                    background: '#fef2f2',
                    color: 'var(--accent)',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: verifying ? 'wait' : 'pointer',
                  }}
                >
                  {verifying ? 'Prüfe Berechtigung...' : 'ID jetzt prüfen & auf 0,00 € freischalten'}
                </button>
              )}

              {verifiedAccess && (
                <div
                  style={{
                    padding: '0.6rem 0.75rem',
                    borderRadius: '6px',
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    fontSize: '0.83rem',
                    fontWeight: 700,
                  }}
                >
                  ✓ Berechtigung bestätigt:{' '}
                  {verifiedAccess.organizationName || verifiedAccess.groupName} (ID:{' '}
                  {verifiedAccess.code})
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {verifyError && (
        <div
          style={{
            marginBottom: '0.9rem',
            padding: '0.7rem 0.85rem',
            borderRadius: '6px',
            background: '#fef2f2',
            border: '1px solid #fca5a5',
            color: '#991b1b',
            fontSize: '0.84rem',
            fontWeight: 600,
            lineHeight: 1.4,
          }}
        >
          {verifyError}
        </div>
      )}

      {/* MAIN ADD TO CART BUTTON */}
      <div style={{ marginTop: '0.25rem', width: '100%' }}>
        {product.badge === 'Ausverkauft' && (
          <div
            style={{
              background: '#ef4444',
              color: 'white',
              padding: '0.8rem',
              borderRadius: '6px',
              fontWeight: 800,
              fontSize: '0.95rem',
              textAlign: 'center',
              marginBottom: '1rem',
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Ausverkauft
          </div>
        )}

        {useCustomCartFlow ? (
          <button
            type="button"
            disabled={product.badge === 'Ausverkauft' || verifying}
            onClick={handleCustomAddToCart}
            style={{
              background: product.badge === 'Ausverkauft' ? '#cbd5e1' : 'var(--accent)',
              color: product.badge === 'Ausverkauft' ? '#94a3b8' : 'white',
              border: 'none',
              padding: '0.9rem 1.4rem',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.55rem',
              fontWeight: 800,
              fontSize: '0.98rem',
              cursor:
                product.badge === 'Ausverkauft'
                  ? 'not-allowed'
                  : verifying
                  ? 'wait'
                  : 'pointer',
              textTransform: 'uppercase',
              width: '100%',
              boxShadow: '0 4px 10px rgba(167, 25, 48, 0.18)',
              letterSpacing: '0.4px',
              opacity: verifying ? 0.8 : 1,
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            {verifying
              ? 'Prüfe Berechtigung...'
              : isExclusiveMember && !verifiedAccess
              ? 'Prüfen & in den Warenkorb'
              : 'In den Warenkorb'}
          </button>
        ) : (
          <AddToCartButton
            size="large"
            disabled={product.badge === 'Ausverkauft'}
            product={{
              id: product.id,
              title: cartTitle,
              price: currentPriceStr,
              image: product.image,
              publisher: product.publisher || null,
              sku: cartSku,
              category: product.category,
            }}
            selectedVariant={variant}
            quantity={variant === 'Digital' ? 1 : quantity}
          />
        )}
      </div>

      {/* Guarantees */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.8rem',
          marginTop: '1.5rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid #e1e1e1',
          fontSize: '0.88rem',
          color: '#333',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#2563eb"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          </svg>
          <strong>
            {variant === 'Digital'
              ? 'Offizieller Verlags-Download von DONAUTON'
              : '3 Jahre DONAUTON Garantie'}
          </strong>
        </div>
      </div>
    </div>
  );
}
