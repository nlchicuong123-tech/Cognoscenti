import { z } from 'zod';
const plain = (max=1200) => z.string().trim().min(1).max(max).refine(v=>!/<\/?[a-z][^>]*>/i.test(v),'HTML is not allowed; use plain text.');
const title = plain(160);
const detail = plain(1200).refine(v=>v.split(/\s+/).length<=100,'Keep each content field within 100 words.');
const BaseCard = {title,badge:plain(50),color:z.enum(['yellow','lime','cyan','pink','purple','white']),tip:plain(280).refine(v=>v.split(/\s+/).length<=40,'Tip must be 40 words or fewer.'),slideRef:plain(50).optional()};
const DefinitionCard = z.object({...BaseCard,type:z.literal('definition'),definition:z.object({term:title,meaning:detail}).strict()}).strict();
const GridCard = z.object({...BaseCard,type:z.literal('grid'),grid:z.array(z.object({title,body:detail}).strict()).min(2).max(6)}).strict();
const TableCard = z.object({...BaseCard,type:z.literal('table'),table:z.object({headers:z.array(title).min(2).max(6),rows:z.array(z.array(plain(240)).min(2).max(6)).min(1).max(12)}).strict().superRefine((t,c)=>t.rows.forEach((r,i)=>{if(r.length!==t.headers.length)c.addIssue({code:'custom',path:['rows',i],message:'Every row must match table header count.'})}))}).strict();
const ExampleCard = z.object({...BaseCard,type:z.literal('example'),example:z.object({scenario:detail,analysis:detail}).strict()}).strict();
const FlashcardCard = z.object({...BaseCard,type:z.literal('flashcard'),flashcard:z.object({question:detail,answer:detail}).strict()}).strict();
// Diagram source is data only. Restrict Mermaid to simple flowchart edges.
const diagramCode = z.string().trim().min(1).max(4000).refine(v => /^flowchart\s+(?:LR|RL|TB|TD|BT)\s+[\s\S]+$/i.test(v) && !/[<\x60{}%]/.test(v) && !/\b(?:click|href|init|style|classDef|linkStyle)\b/i.test(v), 'Use a plain flowchart with text labels.');
const MermaidCard = z.object({...BaseCard,type:z.literal('mermaid'),code:diagramCode}).strict();
const FormulaCard = z.object({...BaseCard,type:z.literal('formula'),latex:z.string().trim().min(1).max(2000).refine(v=>!/[<>]/.test(v),'HTML is not allowed.'),notes:z.array(detail).max(6).default([])}).strict();
const ChartCard = z.object({...BaseCard,type:z.literal('chart'),chartType:z.enum(['bar','line']),labels:z.array(plain(100)).min(1).max(20),datasets:z.array(z.object({label:plain(100),data:z.array(z.number().finite()).min(1).max(20),color:z.string().regex(/^#[0-9a-f]{6}$/i)}).strict()).min(1).max(6)}).strict().superRefine((v,c)=>v.datasets.forEach((ds,i)=>{if(ds.data.length!==v.labels.length)c.addIssue({code:'custom',path:['datasets',i,'data'],message:'Data must match labels.'})}));
// A refined object cannot be a discriminated-union member in Zod 3.
export const CardSchema=z.union([DefinitionCard,GridCard,TableCard,ExampleCard,FlashcardCard,MermaidCard,FormulaCard,ChartCard]);
export const PartSchema=z.object({id:z.union([z.string().trim().min(1),z.number().int().positive()]),shortTitle:plain(80),title,theme:plain(80),cards:z.array(CardSchema).min(3).max(6)}).strict();
const QuestionBase={id:z.union([z.string().trim().min(1),z.number().int().positive()]),partId:z.union([z.string().trim().min(1),z.number().int().positive()]),partLabel:plain(100),prompt:detail,explanation:detail};
const McqQuestion=z.object({...QuestionBase,type:z.literal('mcq'),options:z.array(plain(240)).min(2).max(6),answer:z.number().int().min(0).max(5)}).strict();
const TfQuestion=z.object({...QuestionBase,type:z.literal('tf'),options:z.tuple([z.literal('True'),z.literal('False')]),answer:z.union([z.boolean(),z.literal(0),z.literal(1)])}).strict();
const FitbQuestion=z.object({...QuestionBase,type:z.literal('fitb'),acceptableAnswers:z.array(plain(160)).min(1).max(8),displayAnswer:plain(240)}).strict();
export const QuestionSchema=z.discriminatedUnion('type',[McqQuestion,TfQuestion,FitbQuestion]).superRefine((q,c)=>{if(q.type==='mcq'&&q.answer>=q.options.length)c.addIssue({code:'custom',path:['answer'],message:'Answer index outside options.'})});
export const CourseContentSchema=z.object({courseMeta:z.object({courseCode:plain(32).refine(v=>/^[A-Z0-9]{2,32}$/.test(v),'Course code must be uppercase alphanumeric.'),title,description:plain(500).optional(),sourceFile:plain(255).optional(),languageMode:z.enum(['en','bilingual']).default('en')}).strict(),coachTips:z.array(plain(280)).min(1).max(8),studyParts:z.array(PartSchema).min(1).max(40),questionsBank:z.array(QuestionSchema).min(1).max(500)}).strict().superRefine((course,c)=>{const ids=new Set(course.studyParts.map(p=>String(p.id)));const questionIds=new Set();course.questionsBank.forEach((q,i)=>{if(!ids.has(String(q.partId)))c.addIssue({code:'custom',path:['questionsBank',i,'partId'],message:'Question references unknown part.'});const questionId=String(q.id);if(questionIds.has(questionId))c.addIssue({code:'custom',path:['questionsBank',i,'id'],message:'Question ids must be unique.'});questionIds.add(questionId)})});
// Backwards-compatible export names for existing app integrations.
export const CourseSchema=CourseContentSchema;
export const StudyCardSchema=CardSchema;
