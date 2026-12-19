// Package templates holds example routines a user can add to their own list
// and then edit like any other routine.
package templates

import "backend/internal/models"

// Action is one action of a template: an Action without ids, status or dates.
type Action struct {
	Name              string                    `json:"name"`
	Mode              string                    `json:"mode"`
	RepetitiveConfig  *models.RepetitiveConfig  `json:"repetitive_config"`
	ProgressiveConfig *models.ProgressiveConfig `json:"progressive_config"`
}

type Template struct {
	TemplateID  string   `json:"template_id"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Category    string   `json:"category"`
	Actions     []Action `json:"actions"`
}

func repeat(name, gap string, every int) Action {
	return Action{
		Name: name, Mode: models.ModeRepetitive,
		RepetitiveConfig: &models.RepetitiveConfig{TimeGap: gap, IntervalValue: every},
	}
}

// steps numbers a progressive sequence 1…n.
func steps(progressionType string, names ...string) []Action {
	out := make([]Action, len(names))
	for i, name := range names {
		out[i] = Action{
			Name: name, Mode: models.ModeProgressive,
			ProgressiveConfig: &models.ProgressiveConfig{SequenceOrder: i + 1, ProgressionType: progressionType},
		}
	}
	return out
}

var all = []Template{
	{
		TemplateID:  "learning",
		Name:        "Learning",
		Description: "Daily self-improvement and skill development",
		Category:    "Personal Growth",
		Actions: append([]Action{
			repeat("Read 10 pages", models.GapDaily, 1),
			repeat("Review flashcards", models.GapDaily, 2),
			repeat("Write a weekly reflection", models.GapWeekly, 1),
		}, steps(models.EachActionPerDay,
			// A 7-lesson course: one lesson a day.
			"TypeScript: basic types",
			"TypeScript: unions & narrowing",
			"TypeScript: generics",
			"TypeScript: utility types",
			"TypeScript: modules",
			"TypeScript: declaration files",
			"TypeScript: project setup",
		)...),
	},
	{
		TemplateID:  "fitness",
		Name:        "Fitness",
		Description: "Build strength and endurance",
		Category:    "Health",
		Actions: append([]Action{
			repeat("Stretch for 10 minutes", models.GapDaily, 1),
			repeat("Strength session", models.GapWeekly, 1),
		}, steps(models.OneAfterAnother,
			// Couch-to-5K: the next run unlocks once the previous one is done.
			"Run 1 km", "Run 2 km", "Run 3 km", "Run 5 km",
		)...),
	},
	{
		TemplateID:  "home",
		Name:        "Home",
		Description: "Keep the house running smoothly",
		Category:    "Chores",
		Actions: []Action{
			repeat("Water the plants", models.GapDaily, 3),
			repeat("Clean the kitchen", models.GapWeekly, 1),
			repeat("Pay rent", models.GapMonthly, 1),
			repeat("Change bed sheets", models.GapWeekly, 2),
		},
	},
	{
		TemplateID:  "spanish",
		Name:        "Spanish",
		Description: "Conversational Spanish practice",
		Category:    "Personal Growth",
		Actions: []Action{
			repeat("Duolingo lesson", models.GapDaily, 1),
		},
	},
}

// All returns every template, in display order.
func All() []Template { return all }

// Get returns the template with the given id.
func Get(id string) (Template, bool) {
	for _, t := range all {
		if t.TemplateID == id {
			return t, true
		}
	}
	return Template{}, false
}

// NewActions turns the template's actions into active actions to create.
func (t Template) NewActions() []models.Action {
	out := make([]models.Action, len(t.Actions))
	for i, a := range t.Actions {
		out[i] = models.Action{
			Name: a.Name, Status: models.StatusActive, Mode: a.Mode,
			RepetitiveConfig: a.RepetitiveConfig, ProgressiveConfig: a.ProgressiveConfig,
		}
	}
	return out
}
