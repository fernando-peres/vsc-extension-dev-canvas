import type { DddRole, DddConfig } from '../types/index';

interface ArtifactHints {
  className: string;
  baseClasses: string[];
  decorators: string[];
  filePath: string;
  isInterface?: boolean;
  isEnum?: boolean;
}

const BASE_CLASS_MAP: Record<string, DddRole> = {
  aggregateroot: 'AggregateRoot',
  aggregate: 'Aggregate',
  entity: 'Entity',
  baseentity: 'Entity',
  valueobject: 'ValueObject',
  vo: 'ValueObject',
  domainevent: 'DomainEvent',
  event: 'DomainEvent',
  domainservice: 'DomainService',
  service: 'DomainService',
  repository: 'Repository',
  baserepository: 'Repository',
  factory: 'Factory',
  command: 'Command',
  query: 'Query',
  dto: 'Dto',
};

const DECORATOR_MAP: Record<string, DddRole> = {
  aggregate: 'AggregateRoot',
  aggregate_root: 'AggregateRoot',
  entity: 'Entity',
  value_object: 'ValueObject',
  valueobject: 'ValueObject',
  domain_event: 'DomainEvent',
  domainevent: 'DomainEvent',
  repository: 'Repository',
  domain_service: 'DomainService',
  factory: 'Factory',
};

const NAME_PATTERNS: [RegExp, DddRole][] = [
  [/AggregateRoot$/i, 'AggregateRoot'],
  [/Aggregate$/i, 'Aggregate'],
  [/Entity$/i, 'Entity'],
  [/ValueObject$|VO$/i, 'ValueObject'],
  [/DomainEvent$|Event$/i, 'DomainEvent'],
  [/Repository$|Repo$/i, 'Repository'],
  [/Factory$/i, 'Factory'],
  [/Service$/i, 'DomainService'],
  [/Command$/i, 'Command'],
  [/Query$/i, 'Query'],
  [/Dto$|DTO$|Request$|Response$/i, 'Dto'],
];

export function detectRole(hints: ArtifactHints, config: Required<DddConfig>): DddRole {
  // Structural type takes highest precedence
  if (hints.isInterface) { return 'Interface'; }
  if (hints.isEnum) { return 'Enum'; }

  // 1. Config override
  for (const rule of config.roles) {
    if (new RegExp(rule.pattern, 'i').test(hints.className)) {
      return rule.role;
    }
  }

  // 2. Decorators
  for (const dec of hints.decorators) {
    const key = dec.toLowerCase().replace(/[^a-z_]/g, '');
    if (DECORATOR_MAP[key]) {
      return DECORATOR_MAP[key];
    }
  }

  // 3. Base classes
  for (const base of hints.baseClasses) {
    const key = base.split('.').pop()!.toLowerCase();
    if (BASE_CLASS_MAP[key]) {
      return BASE_CLASS_MAP[key];
    }
  }

  // 4. Naming convention
  for (const [pattern, role] of NAME_PATTERNS) {
    if (pattern.test(hints.className)) {
      if (role === 'DomainService' && hints.filePath.includes('/application/')) {
        return 'ApplicationService';
      }
      return role;
    }
  }

  return 'Unknown';
}
