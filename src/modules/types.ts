export interface AutomationModule {
  id: string;
  name: string;
  enabled: boolean;
  description: string;
  start(): Promise<void>;
  stop(): Promise<void>;
}
