export interface TagDTO {
  id: number;
  name: string;
  color: string;
  archived: boolean;
  processCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagRefDTO {
  id: number;
  name: string;
  color: string;
  archived: boolean;
}
