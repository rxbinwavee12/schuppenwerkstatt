export type CrewRole = 'Chef-Schrauber' | 'Elektrik/IT' | 'Getränke-Wart' | 'Sound-DJ' | 'Stammgast';

export interface UserProfile {
  id: string;
  name: string;
  role: CrewRole;
  color: string;
}

export interface Vehicle {
  id: string;
  type: 'Auto' | 'Moped' | 'Scooter' | 'Projekt';
  ownerId: string;
  name: string;
  mileage: number;
  year: number;
  status: 'Läuft' | 'Auf der Bühne' | 'Baustelle';
}

export interface Drink {
  id: string;
  name: string;
  stock: number;
  minStock: number;
  price: number;
}

export interface Transaction {
  id: string;
  userId: string;
  amount: number;
  type: 'buy' | 'deposit';
  date: string;
  description: string;
}

export type ThemeType = 'dark' | 'light' | 'system';
