// Keep the HTTP gateway and test server private to the editor.
export { deleteCourse, listMyCourses, newCourse, openCourse } from './editor';
export type {
    BoundBoard,
    CourseEditor,
    EditorDeps,
    EditorState,
    NewResult,
    OpenResult,
} from './editor';
export {
    COURSE_KINDS,
    DEFAULT_OFFERED_MODES,
    ITEM_MODES,
    MILESTONE_TEXT_LIMIT,
    OFFERED_MODES,
    SECTION_DESCRIPTION_LIMIT,
    STEP_KINDS,
} from './model';
export type {
    ApplyResult,
    Audience,
    CourseFamily,
    CourseKind,
    CourseOrder,
    CourseOutline,
    CourseRef,
    CourseSettings,
    CourseSummary,
    EditError,
    EditOp,
    ImportOptions,
    ImportPreview,
    ImportProblem,
    ImportResult,
    ImportSection,
    ItemId,
    ItemMode,
    ItemPlan,
    ItemSettings,
    ItemView,
    MilestoneMode,
    MilestoneText,
    MoveTexts,
    NewGame,
    OfferedMode,
    PgnImport,
    Placement,
    RebaseReport,
    SaveBlock,
    SaveState,
    SectionId,
    SectionSettings,
    SectionView,
    Side,
    StepKind,
    TextResult,
    TooLarge,
    UnsafeText,
} from './model';

export { blankGame, readPgnImport } from './itemPgn';

export { readCourse } from './courseDoc';
export { orderedSections } from './courseOrder';
export { courseStore } from './courseStore';
export type { CourseStore } from './courseStore';
export { automaticMode, chapterModes, isEmptyPage, resolvePlan } from './itemPgn';
export type { ModeLists, PlanDefaults } from './itemPgn';

export { readIntro, readMoveTexts } from './itemPgn';
export { readLesson, studentStep } from './lesson';
export type { Lesson, LessonStep } from './lesson';
export {
    completedLessonState,
    initialLessonState,
    readPreface,
    reduceLesson,
    sameMove,
} from './lessonPlayer';
export type {
    Hint,
    HintChoice,
    LessonEffect,
    LessonEvent,
    LessonResult,
    LessonState,
    MoveInput,
    Square,
} from './lessonPlayer';

export { canCreateCourse, canEditCourse, canShowMyCourses, memberCoursesOpen } from './families';
