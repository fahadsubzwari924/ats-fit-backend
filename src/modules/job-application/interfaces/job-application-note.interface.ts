/** One note as the API returns it (camelCase like `GET /jobs`). */
export interface IJobApplicationNoteView {
  id: string;
  jobApplicationId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IJobApplicationNoteList {
  items: IJobApplicationNoteView[];
  total: number;
}
