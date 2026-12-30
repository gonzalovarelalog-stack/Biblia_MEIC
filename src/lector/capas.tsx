import { GraduationCap, Heart, Presentation, Sprout, type LucideIcon } from 'lucide-react'
import type { NivelEstudio } from '../dominio/esquema'

export const CAPAS: Record<NivelEstudio, { nombre: string; icono: LucideIcon; ayuda: string }> = {
  principiante: { nombre: 'Principiante', icono: Sprout, ayuda: 'Introducción, bosquejo y resumen sencillo' },
  devocional: { nombre: 'Devocional', icono: Heart, ayuda: 'Aplicación práctica y preguntas de reflexión' },
  ensenanza: { nombre: 'Enseñanza', icono: Presentation, ayuda: 'Cadenas temáticas y referencias cruzadas' },
  academico: { nombre: 'Académico', icono: GraduationCap, ayuda: 'Strong, contexto histórico y patrística' },
}
