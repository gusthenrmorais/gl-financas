"use client";
// Ícones de categoria/objetivo (lucide) e lista de cores. A chave é o que fica salvo no Estado.
import {
  Utensils, Tv, Gem, Home, Users, ShoppingBag, Cloud, BookOpen, Shirt, Baby, TrendingUp, Gamepad2, Smile,
  Landmark, MoreHorizontal, User, Zap, Gift, PiggyBank, HeartPulse, Wrench, ShoppingCart, Receipt, Car, Plane,
  Briefcase, Coins, Award, Wallet, CreditCard, Fuel, Dumbbell, PawPrint, GraduationCap, Music, Coffee, Smartphone,
  Wifi, Droplet, Lightbulb, Bus, Bike, Stethoscope, Pill, Scissors, Hammer, Church, Heart, Star, Target, Trophy,
  Umbrella, Building2, Banknote, HandCoins, type LucideIcon,
} from "lucide-react";

export const ICONES: Record<string, LucideIcon> = {
  alimentacao: Utensils,
  assinatura: Tv,
  beleza: Gem,
  casa: Home,
  casamento: Users,
  compras: ShoppingBag,
  doacao: Cloud,
  educacao: BookOpen,
  emprestimo: Shirt,
  bebe: Baby,
  investimento: TrendingUp,
  lazer: Gamepad2,
  crianca: Smile,
  banco: Landmark,
  outros: MoreHorizontal,
  pessoa: User,
  pix: Zap,
  presente: Gift,
  previdencia: PiggyBank,
  saude: HeartPulse,
  servicos: Wrench,
  supermercado: ShoppingCart,
  tarifa: Receipt,
  transporte: Car,
  viagem: Plane,
  salario: Briefcase,
  moedas: Coins,
  premio: Award,
  carteira: Wallet,
  cartao: CreditCard,
  combustivel: Fuel,
  academia: Dumbbell,
  pet: PawPrint,
  formatura: GraduationCap,
  musica: Music,
  cafe: Coffee,
  celular: Smartphone,
  internet: Wifi,
  agua: Droplet,
  luz: Lightbulb,
  onibus: Bus,
  bike: Bike,
  medico: Stethoscope,
  remedio: Pill,
  cabelo: Scissors,
  reforma: Hammer,
  igreja: Church,
  coracao: Heart,
  estrela: Star,
  alvo: Target,
  trofeu: Trophy,
  seguro: Umbrella,
  imovel: Building2,
  dinheiro: Banknote,
  renda: HandCoins,
};

export function Icone({ nome, size = 16, className, color }: { nome: string; size?: number; className?: string; color?: string }) {
  const C = ICONES[nome] ?? MoreHorizontal;
  return <C size={size} className={className} color={color} strokeWidth={1.8} />;
}

export const CORES = [
  "#E53935", "#D81B60", "#8E24AA", "#6515DD", "#3949AB", "#2962FF", "#1E88E5", "#4A90E2", "#039BE5",
  "#00ACC1", "#00897B", "#00796B", "#43A047", "#7CB342", "#6B8E23", "#C0CA33", "#FDD835", "#F6C344",
  "#FFB300", "#FB8C00", "#F4511E", "#6D4C41", "#757575", "#546E7A", "#1B5E20", "#2614F5", "#B71C1C",
];

/** Bolinha colorida com o ícone branco dentro (padrão da lista de categorias). */
export function BolaIcone({ icone, cor, size = 32 }: { icone: string; cor: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ background: cor, width: size, height: size }}
    >
      <Icone nome={icone} size={Math.round(size * 0.5)} color="#fff" />
    </span>
  );
}
