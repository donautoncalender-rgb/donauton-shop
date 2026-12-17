'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export interface CartAccessVerification {
  groupId: string;
  groupName: string;
  code: string;
  organizationName?: string | null;
}

export interface CartSelectedPart {
  id: string;
  instrument: string;
}

export interface CartItem {
  id: string;
  cartKey?: string;
  suiteWorkId?: string | null;
  title: string;
  price: number;
  quantity: number;
  variant: string;
  image: string;
  publisher?: string | null;
  sku?: string | null;
  category?: string | null;
  selectedParts?: CartSelectedPart[] | null;
  accessVerification?: CartAccessVerification | null;
}

export function getCartItemKey(item: Pick<CartItem, 'id' | 'variant' | 'selectedParts' | 'cartKey'>): string {
  if (item.cartKey) return item.cartKey;
  const partsSig =
    item.selectedParts && item.selectedParts.length > 0
      ? item.selectedParts
          .map((p) => p.id)
          .sort()
          .join(',')
      : 'COMPLETE';
  return `${item.id}::${item.variant}::${partsSig}`;
}

interface CartContextType {
  items: CartItem[];
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  addToCart: (item: CartItem) => void;
  removeFromCart: (id: string, variant: string, cartKey?: string) => void;
  updateQuantity: (id: string, variant: string, quantity: number, cartKey?: string) => void;
  cartTotal: number;
  cartCount: number;
  clearCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Load from localStorage initially
  useEffect(() => {
    try {
      const stored = localStorage.getItem('donauton_cart');
      if (stored) setItems(JSON.parse(stored));
    } catch (e) {
      console.warn('Failed to load cart', e);
    }
  }, []);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('donauton_cart', JSON.stringify(items));
  }, [items]);

  const openCart = () => setIsCartOpen(true);
  const closeCart = () => setIsCartOpen(false);
  const toggleCart = () => setIsCartOpen((prev) => !prev);

  const addToCart = (newItem: CartItem) => {
    const incomingKey = getCartItemKey(newItem);
    const normalizedItem: CartItem = { ...newItem, cartKey: incomingKey };

    setItems((prevItems) => {
      const existing = prevItems.find((i) => getCartItemKey(i) === incomingKey);
      if (existing) {
        // Digital items remain quantity 1 (update credentials/selection in-place)
        if (normalizedItem.variant === 'Digital') {
          return prevItems.map((i) =>
            getCartItemKey(i) === incomingKey ? { ...normalizedItem, quantity: 1 } : i
          );
        }
        return prevItems.map((i) =>
          getCartItemKey(i) === incomingKey
            ? { ...i, quantity: i.quantity + normalizedItem.quantity }
            : i
        );
      }
      return [...prevItems, normalizedItem];
    });
  };

  const removeFromCart = (id: string, variant: string, cartKey?: string) => {
    setItems((prevItems) =>
      prevItems.filter((i) =>
        cartKey ? getCartItemKey(i) !== cartKey : !(i.id === id && i.variant === variant)
      )
    );
  };

  const updateQuantity = (id: string, variant: string, quantity: number, cartKey?: string) => {
    if (quantity < 1) return;
    setItems((prevItems) =>
      prevItems.map((i) => {
        const match = cartKey ? getCartItemKey(i) === cartKey : i.id === id && i.variant === variant;
        if (!match) return i;
        if (i.variant === 'Digital') return { ...i, quantity: 1 };
        return { ...i, quantity };
      })
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const cartTotal = items.reduce((total, item) => {
    const p = parseFloat(item.price as any);
    return total + (isNaN(p) ? 0 : p) * item.quantity;
  }, 0);
  const cartCount = items.reduce((count, item) => count + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        isCartOpen,
        openCart,
        closeCart,
        toggleCart,
        addToCart,
        removeFromCart,
        updateQuantity,
        cartTotal,
        cartCount,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
