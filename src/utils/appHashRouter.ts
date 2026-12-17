import type { AppMode, AppTab, CommunitySectionTab } from '../app/lazyViews';

export type TrainingSectionId =
  | 'today'
  | 'routines'
  | 'programs'
  | 'create'
  | 'library'
  | 'my_training';

export type MyTrainingSubTabId = 'history' | 'stats' | 'planner' | 'timers';

export interface AlbaRouteState {
  appMode: AppMode;
  activeTab: AppTab;
  communitySection: CommunitySectionTab;
  trainingSection: TrainingSectionId;
  selectedProgramId: string | null;
  myTrainingSubTab: MyTrainingSubTabId;
  viewedProfileUid: string | null;
}

export const DEFAULT_ALBA_ROUTE: AlbaRouteState = {
  appMode: 'fitness',
  activeTab: 'home',
  communitySection: 'wall',
  trainingSection: 'routines',
  selectedProgramId: null,
  myTrainingSubTab: 'history',
  viewedProfileUid: null,
};

function cleanSegment(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export function buildHashFromRouteState(state: AlbaRouteState): string {
  if (state.activeTab === 'messages') {
    return '#/social/mensajes';
  }
  if (state.activeTab === 'notifications') {
    return '#/social/notificaciones';
  }
  if (state.activeTab === 'settings_hub') {
    return '#/menu';
  }
  if (state.activeTab === 'profile') {
    if (state.viewedProfileUid) {
      return `#/social/perfil/${encodeURIComponent(state.viewedProfileUid)}`;
    }
    return '#/perfil';
  }
  if (state.appMode === 'social' || state.activeTab === 'community') {
    if (state.viewedProfileUid) {
      return `#/social/perfil/${encodeURIComponent(state.viewedProfileUid)}`;
    }
    switch (state.communitySection) {
      case 'videos':
        return '#/social/videos';
      case 'explore':
        return '#/social/explorar';
      case 'studies':
        return '#/social/estudios';
      case 'wall':
      default:
        return '#/social/feed';
    }
  }

  switch (state.activeTab) {
    case 'home':
      return '#/inicio';
    case 'nutrition':
      return '#/nutricion';
    case 'progress':
      return '#/progreso';
    case 'training': {
      if (state.trainingSection === 'programs') {
        if (state.selectedProgramId) {
          return `#/entrenamiento/programas/${encodeURIComponent(state.selectedProgramId)}`;
        }
        return '#/entrenamiento/programas';
      }
      if (state.trainingSection === 'today') return '#/entrenamiento/hoy';
      if (state.trainingSection === 'create') return '#/entrenamiento/crear';
      if (state.trainingSection === 'library') return '#/entrenamiento/biblioteca';
      if (state.trainingSection === 'my_training') {
        switch (state.myTrainingSubTab) {
          case 'stats':
            return '#/entrenamiento/estadisticas';
          case 'planner':
            return '#/entrenamiento/planificador';
          case 'timers':
            return '#/entrenamiento/temporizadores';
          case 'history':
          default:
            return '#/entrenamiento/historial';
        }
      }
      return '#/entrenamiento/rutinas';
    }
    default:
      return '#/inicio';
  }
}

export function parseRouteStateFromHash(hashRaw: string): AlbaRouteState | null {
  const cleaned = (hashRaw || '').replace(/^#/, '').trim();
  if (!cleaned || cleaned === '/') return null;

  const segments = cleaned
    .replace(/^\/+/, '')
    .split('/')
    .map(cleanSegment)
    .filter(Boolean);

  if (segments.length === 0) return null;
  const [root, second, third] = segments;

  if (root === 'inicio' || root === 'home') {
    return { ...DEFAULT_ALBA_ROUTE, appMode: 'fitness', activeTab: 'home' };
  }
  if (root === 'nutricion' || root === 'nutrition') {
    return { ...DEFAULT_ALBA_ROUTE, appMode: 'fitness', activeTab: 'nutrition' };
  }
  if (root === 'progreso' || root === 'progress') {
    return { ...DEFAULT_ALBA_ROUTE, appMode: 'fitness', activeTab: 'progress' };
  }
  if (root === 'perfil' || root === 'profile') {
    return { ...DEFAULT_ALBA_ROUTE, appMode: 'fitness', activeTab: 'profile' };
  }
  if (root === 'menu' || root === 'configuracion' || root === 'settings') {
    return { ...DEFAULT_ALBA_ROUTE, appMode: 'fitness', activeTab: 'settings_hub' };
  }

  if (root === 'entrenamiento' || root === 'training') {
    if (second === 'programas' || second === 'programs') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'programs',
        selectedProgramId: third || null,
      };
    }
    if (second === 'hoy' || second === 'today') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'today',
      };
    }
    if (second === 'crear' || second === 'create') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'create',
      };
    }
    if (second === 'biblioteca' || second === 'library') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'library',
      };
    }
    if (second === 'historial' || second === 'history') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'my_training',
        myTrainingSubTab: 'history',
      };
    }
    if (second === 'estadisticas' || second === 'stats') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'my_training',
        myTrainingSubTab: 'stats',
      };
    }
    if (second === 'planificador' || second === 'planner') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'my_training',
        myTrainingSubTab: 'planner',
      };
    }
    if (second === 'temporizadores' || second === 'timers') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'fitness',
        activeTab: 'training',
        trainingSection: 'my_training',
        myTrainingSubTab: 'timers',
      };
    }
    return {
      ...DEFAULT_ALBA_ROUTE,
      appMode: 'fitness',
      activeTab: 'training',
      trainingSection: 'routines',
    };
  }

  if (root === 'social' || root === 'comunidad' || root === 'community') {
    if ((second === 'perfil' || second === 'profile') && third) {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'social',
        activeTab: 'profile',
        communitySection: 'wall',
        viewedProfileUid: third,
      };
    }
    if (second === 'mensajes' || second === 'messages') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'social',
        activeTab: 'messages',
        communitySection: 'wall',
        viewedProfileUid: null,
      };
    }
    if (second === 'notificaciones' || second === 'notifications') {
      return {
        ...DEFAULT_ALBA_ROUTE,
        appMode: 'social',
        activeTab: 'notifications',
        communitySection: 'wall',
        viewedProfileUid: null,
      };
    }
    const sectionMap: Record<string, CommunitySectionTab> = {
      feed: 'wall',
      wall: 'wall',
      videos: 'videos',
      explorar: 'explore',
      explore: 'explore',
      estudios: 'studies',
      studies: 'studies',
    };
    return {
      ...DEFAULT_ALBA_ROUTE,
      appMode: 'social',
      activeTab: 'community',
      communitySection: sectionMap[second || 'feed'] || 'wall',
      viewedProfileUid: null,
    };
  }

  return null;
}

export function getRouteBreadcrumbLabel(state: AlbaRouteState): string {
  if (state.activeTab === 'messages') return 'Alba Social / Mensajes';
  if (state.activeTab === 'notifications') return 'Alba Social / Notificaciones';
  if (state.activeTab === 'settings_hub') {
    return 'Alba Fitness / Menú y Configuración';
  }
  if (state.activeTab === 'profile') {
    return state.viewedProfileUid ? 'Alba Social / Perfil' : 'Alba Fitness / Perfil y Ajustes';
  }
  if (state.appMode === 'social' || state.activeTab === 'community') {
    const labels: Record<CommunitySectionTab, string> = {
      wall: 'Alba Social / Feed',
      videos: 'Alba Social / Vídeos',
      explore: 'Alba Social / Explorar y Comunidad',
      studies: 'Alba Social / Estudios y Ciencia',
    };
    return labels[state.communitySection] || 'Alba Social';
  }
  switch (state.activeTab) {
    case 'home':
      return 'Alba Fitness / Inicio';
    case 'nutrition':
      return 'Alba Fitness / Nutrición';
    case 'progress':
      return 'Alba Fitness / Progreso';
    case 'training': {
      if (state.trainingSection === 'programs') {
        return state.selectedProgramId
          ? 'Entrenamiento / Mis programas / Detalle'
          : 'Entrenamiento / Mis programas';
      }
      const map: Record<TrainingSectionId, string> = {
        today: 'Entrenamiento / Hoy',
        routines: 'Entrenamiento / Mis rutinas',
        programs: 'Entrenamiento / Mis programas',
        create: 'Entrenamiento / Crear rutina',
        library: 'Entrenamiento / Biblioteca',
        my_training:
          state.myTrainingSubTab === 'stats'
            ? 'Entrenamiento / Estadísticas'
            : state.myTrainingSubTab === 'planner'
            ? 'Entrenamiento / Planificador'
            : state.myTrainingSubTab === 'timers'
            ? 'Entrenamiento / Temporizadores'
            : 'Entrenamiento / Historial',
      };
      return map[state.trainingSection];
    }
    default:
      return 'Alba Fitness';
  }
}
